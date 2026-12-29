///
// Publicação REAL no Instagram @autorola.brasil via conector (owner toolkit):
// contêiner (imagem + legenda) + publish. Também serve ao cron dos posts
// agendados e à publicação imediata aprovada pelo usuário.
//
// ⚠️ NÃO REMOVA nem mova o cronAdd 'scheduled_posts_tick' deste arquivo em um
// refactor: ele é o ÚNICO registro do job que publica os posts agendados
// (*/5 * * * *). Recriá-lo em outro hook duplicaria o id (conflito no boot do
// PocketBase) e apagá-lo faria os agendamentos nunca mais serem publicados.
// Verificação pós-deploy: list_scheduled_jobs deve mostrá-lo RUNNING.
//
// IMPORTANTE (limitação do JSVM do PocketBase): cada callback roda num pool de
// VM separado, então TODA a lógica (constantes inclusas) fica inline no callback.
// API de arquivos do JSVM: $filesystem.fileFromBytes(bytes, name) cria o file
// para um record — NÃO existe form.newFileFromBase64 nem formData; o base64 do
// cliente é decodificado com Buffer.from(b64, 'base64').
//
// ⚠️ media_type na action de contêiner do conector só aceita 'REELS',
// 'CAROUSEL' ou 'STORIES'. Para imagem única (o caso comum aqui) o campo
// deve ser OMITIDO — é o comportamento padrão da API. Enviar 'photo'/'IMAGE'
//'POST' etc. devolve "Input should be 'REELS', 'CAROUSEL' or 'STORIES'".

// ---------- Cron: publica posts agendados cuja hora chegou ----------
cronAdd('scheduled_posts_tick', '*/5 * * * *', () => {
  try {
    const nowStr = new Date().toISOString().replace('T', ' ')
    // Só posts pending com scheduled_at <= agora
    const due = $app.findRecordsByFilter(
      'scheduled_posts',
      "status = 'pending' && scheduled_at <= {:now}",
      'scheduled_at',
      5,
      0,
      { now: nowStr },
    )
    for (const rec of due) {
      try {
        // URL pública e estável do arquivo (o servidor do Instagram baixa a imagem)
        const baseUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
        if (!baseUrl) throw new Error('Servidor sem URL pública configurada (PB_INSTANCE_URL)')
        const imageUrl =
          baseUrl.replace(/\/$/, '') +
          '/api/files/scheduled_posts/' +
          rec.id +
          '/' +
          rec.getString('image')
        const caption = rec.getString('caption')
        const hashtags = rec.getString('hashtags')
        const fullCaption = hashtags ? caption + '\n\n' + hashtags : caption

        // 1. Contêiner (imagem + legenda)
        let res = $connectors.executeAsOwner('INSTAGRAM_POST_IG_USER_MEDIA', {
          ig_user_id: '29542475718671207',
          image_url: imageUrl,
          // Imagem única = padrão da API: media_type é omitido (só REELS/
          // CAROUSEL/STORIES são aceitos no campo).
          caption: fullCaption,
        })
        if (!res || res.successful !== true) {
          throw new Error(
            'Conector Instagram indisponível: ' + ((res && res.error) || 'resposta inválida'),
          )
        }
        const container = res.data || {}
        const creationId =
          container.creation_id ||
          container.id ||
          (container.data && (container.data.creation_id || container.data.id))
        if (!creationId) throw new Error('Publicação: contêiner não retornou um ID')

        // 2. Publish (a própria ação aguarda o processamento antes de publicar)
        res = $connectors.executeAsOwner('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', {
          ig_user_id: '29542475718671207',
          creation_id: String(creationId),
          max_wait_seconds: 60,
        })
        if (!res || res.successful !== true) {
          throw new Error(
            'Conector Instagram (publish) falhou: ' + ((res && res.error) || 'resposta inválida'),
          )
        }
        const published = res.data || {}
        const mediaId =
          published.media_id ||
          published.id ||
          (published.data && (published.data.media_id || published.data.id))
        if (!mediaId) throw new Error('Publicação: resposta sem ID da mídia publicada')

        rec.set('status', 'published')
        rec.set('ig_media_id', String(mediaId))
        rec.set('published_at', new Date().toISOString().replace('T', ' '))
        rec.set('error_message', '')
        $app.save(rec)
        console.log('scheduled_posts_tick: publicado', rec.id, String(mediaId))
      } catch (err) {
        rec.set('status', 'failed')
        rec.set('error_message', String((err && err.message) || err).slice(0, 1900))
        $app.save(rec)
        console.error('scheduled_posts_tick: falhou', rec.id, err && (err.message || err))
      }
    }
  } catch (e) {
    console.error('scheduled_posts_tick falhou', e && (e.message || e))
  }
})

// ---------- Rota: publica AGORA um post (imagem base64 + legenda) ----------
routerAdd(
  'POST',
  '/backend/v1/posts/publish',
  (e) => {
    if (!e.auth || !e.auth.id) return e.unauthorizedError('Faça login para publicar')

    const form = e.requestInfo().body || {}
    const caption = String(form.caption || '').trim()
    const hashtags = String(form.hashtags || '').trim()
    if (!caption) return e.badRequestError('A descrição do post é obrigatória')
    const fullCaption = hashtags ? caption + '\n\n' + hashtags : caption

    // A imagem chega como data URL base64 no body (padrão das rotas JSVM)
    const imageB64 = String(form.image || '').trim()
    if (!imageB64 || imageB64.indexOf('base64,') === -1) {
      return e.badRequestError('Envie uma imagem para publicar')
    }
    const b64Data = imageB64.slice(imageB64.indexOf('base64,') + 7)
    const ext = imageB64.startsWith('data:image/png')
      ? 'png'
      : imageB64.startsWith('data:image/webp')
        ? 'webp'
        : 'jpg'

    let recId = ''
    try {
      // 1. Grava o record (histórico do painel; a imagem fica no próprio post)
      const bytes = Buffer.from(b64Data, 'base64') // fileFromBytes quer bytes, não base64
      const imageFile = $filesystem.fileFromBytes(bytes, 'upload.' + ext)
      const rec = new Record($app.findCollectionByNameOrId('scheduled_posts'))
      rec.set('caption', fullCaption)
      rec.set('hashtags', hashtags)
      rec.set('origin', 'manual')
      rec.set('status', 'pending')
      rec.set('scheduled_at', new Date().toISOString().replace('T', ' '))
      rec.set('created_by', e.auth.id)
      rec.set('image', imageFile)
      $app.save(rec)
      recId = rec.id

      // 2. Contêiner + publish com a URL pública do arquivo
      const baseUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
      if (!baseUrl) throw new Error('Servidor sem URL pública configurada (PB_INSTANCE_URL)')
      const imageUrl =
        baseUrl.replace(/\/$/, '') +
        '/api/files/scheduled_posts/' +
        rec.id +
        '/' +
        rec.getString('image')

      let res = $connectors.executeAsOwner('INSTAGRAM_POST_IG_USER_MEDIA', {
        ig_user_id: '29542475718671207',
        image_url: imageUrl,
        // Imagem única = padrão da API: media_type é omitido (só REELS/
        // CAROUSEL/STORIES são aceitos no campo).
        caption: fullCaption,
      })
      if (!res || res.successful !== true) {
        throw new Error(
          'Conector Instagram indisponível: ' + ((res && res.error) || 'resposta inválida'),
        )
      }
      const container = res.data || {}
      const creationId =
        container.creation_id ||
        container.id ||
        (container.data && (container.data.creation_id || container.data.id))
      if (!creationId) throw new Error('Contêiner não retornou um ID')

      res = $connectors.executeAsOwner('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', {
        ig_user_id: '29542475718671207',
        creation_id: String(creationId),
        max_wait_seconds: 60,
      })
      if (!res || res.successful !== true) {
        throw new Error(
          'Conector Instagram (publish) falhou: ' + ((res && res.error) || 'resposta inválida'),
        )
      }
      const published = res.data || {}
      const mediaId =
        published.media_id ||
        published.id ||
        (published.data && (published.data.media_id || published.data.id))
      if (!mediaId) throw new Error('Resposta sem ID da mídia publicada')

      rec.set('status', 'published')
      rec.set('ig_media_id', String(mediaId))
      rec.set('published_at', new Date().toISOString().replace('T', ' '))
      rec.set('error_message', '')
      $app.save(rec)
      return e.json(200, { ok: true, id: rec.id, ig_media_id: String(mediaId) })
    } catch (err) {
      const detail = String((err && err.message) || err)
      console.error('posts/publish falhou', recId, detail)
      // O record pode nem ter sido criado ainda (falha antes do save) — só
      // marca falha quando ele existe.
      if (recId) {
        try {
          const failed = $app.findRecordById('scheduled_posts', recId)
          failed.set('status', 'failed')
          failed.set('error_message', detail.slice(0, 1900))
          $app.save(failed)
        } catch (_) {}
      }
      return e.json(502, {
        code: 502,
        message: 'Falha ao publicar no Instagram',
        detail: detail,
      })
    }
  },
  $apis.requireAuth(),
)
