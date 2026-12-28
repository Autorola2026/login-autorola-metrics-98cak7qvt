///
// Publicação REAL no Instagram @autorola.brasil via conector (owner toolkit):
// contêiner (imagem + legenda) + publish. Também serve ao cron dos posts
// agendados e à publicação imediata aprovada pelo usuário.
//
// IMPORTANTE (limitação do JSVM do PocketBase): cada callback roda num pool de
// VM separado, então TODA a lógica (constantes inclusas) fica inline no callback.

// ---------- Cron: publica posts agendados cuja hora chegou ----------
cronAdd('scheduled_posts_tick', '*/5 * * * *', () => {
  const IG_USER_ID = '29542475718671207'
  const publishNow = (app, rec, imageUrl, caption) => {
    const exec = (tool, args) => {
      const res = $connectors.executeAsOwner(tool, args)
      if (!res || res.successful !== true) {
        throw new Error(
          'Conector Instagram indisponível: ' + ((res && res.error) || 'resposta inválida'),
        )
      }
      return res.data
    }
    // 1. Contêiner (imagem + legenda)
    const container = exec('INSTAGRAM_POST_IG_USER_MEDIA', {
      ig_user_id: IG_USER_ID,
      image_url: imageUrl,
      media_type: 'photo',
      caption: caption,
    })
    const creationId =
      (container && (container.creation_id || container.id)) ||
      (container && container.data && (container.data.creation_id || container.data.id))
    if (!creationId) throw new Error('Publicação: contêiner não retornou um ID')

    // 2. Publish (a própria ação aguarda o processamento antes de publicar)
    const published = exec('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', {
      ig_user_id: IG_USER_ID,
      creation_id: String(creationId),
      max_wait_seconds: 60,
    })
    const mediaId =
      (published && (published.media_id || published.id)) ||
      (published && published.data && (published.data.media_id || published.data.id))
    if (!mediaId) throw new Error('Publicação: resposta sem ID da mídia publicada')
    return { mediaId: String(mediaId) }
  }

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
        // URL pública e estável do arquivo (o Instagram precisa baixar a imagem)
        const baseUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
        const fileName = rec.getString('image')
        const imageUrl =
          baseUrl.replace(/\/$/, '') + '/api/files/scheduled_posts/' + rec.id + '/' + fileName
        const caption = rec.getString('caption')
        const hashtags = rec.getString('hashtags')
        const fullCaption = hashtags ? caption + '\n\n' + hashtags : caption
        const out = publishNow($app, rec, imageUrl, fullCaption)
        rec.set('status', 'published')
        rec.set('ig_media_id', out.mediaId)
        rec.set('published_at', new Date().toISOString().replace('T', ' '))
        rec.set('error_message', '')
        $app.save(rec)
        console.log('scheduled_posts_tick: publicado', rec.id, out.mediaId)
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

// ---------- Rota: publica AGORA um post (upload do arquivo + legenda) ----------
routerAdd(
  'POST',
  '/backend/v1/posts/publish',
  (e) => {
    const IG_USER_ID = '29542475718671207'
    const exec = (tool, args) => {
      const res = $connectors.executeAsOwner(tool, args)
      if (!res || res.successful !== true) {
        throw new Error(
          'Conector Instagram indisponível: ' + ((res && res.error) || 'resposta inválida'),
        )
      }
      return res.data
    }

    if (!e.auth || !e.auth.id) return e.unauthorizedError('Faça login para publicar')

    const form = e.requestInfo().body || {}
    const caption = String(form.caption || '').trim()
    const hashtags = String(form.hashtags || '').trim()
    if (!caption) return e.badRequestError('A descrição do post é obrigatória')
    const fullCaption = hashtags ? caption + '\n\n' + hashtags : caption

    // 1. A imagem chega como data URL base64 no body (padrão das rotas JSVM)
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
    const imageFile = form.newFileFromBase64(b64Data, 'upload.' + ext)

    const col = $app.findCollectionByNameOrId('scheduled_posts')
    const rec = new Record(col)
    rec.set('caption', fullCaption)
    rec.set('hashtags', hashtags)
    rec.set('origin', 'manual')
    rec.set('status', 'pending')
    rec.set('scheduled_at', new Date().toISOString().replace('T', ' '))
    rec.set('created_by', e.auth.id)
    rec.set('image', imageFile)
    $app.save(rec)

    // 2. Contêiner + publish com a URL pública do arquivo
    try {
      const baseUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
      if (!baseUrl) throw new Error('Servidor sem URL pública configurada (PB_INSTANCE_URL)')
      const imageUrl =
        baseUrl.replace(/\/$/, '') +
        '/api/files/scheduled_posts/' +
        rec.id +
        '/' +
        rec.getString('image')
      const container = exec('INSTAGRAM_POST_IG_USER_MEDIA', {
        ig_user_id: IG_USER_ID,
        image_url: imageUrl,
        media_type: 'photo',
        caption: fullCaption,
      })
      const creationId =
        (container && (container.creation_id || container.id)) ||
        (container && container.data && (container.data.creation_id || container.data.id))
      if (!creationId) throw new Error('Contêiner não retornou um ID')
      const published = exec('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', {
        ig_user_id: IG_USER_ID,
        creation_id: String(creationId),
        max_wait_seconds: 60,
      })
      const mediaId =
        (published && (published.media_id || published.id)) ||
        (published && published.data && (published.data.media_id || published.data.id))
      if (!mediaId) throw new Error('Resposta sem ID da mídia publicada')
      rec.set('status', 'published')
      rec.set('ig_media_id', String(mediaId))
      rec.set('published_at', new Date().toISOString().replace('T', ' '))
      rec.set('error_message', '')
      $app.save(rec)
      return e.json(200, { ok: true, id: rec.id, ig_media_id: String(mediaId) })
    } catch (err) {
      rec.set('status', 'failed')
      rec.set('error_message', String((err && err.message) || err).slice(0, 1900))
      $app.save(rec)
      return e.json(502, {
        error: 'Falha ao publicar no Instagram',
        detail: String((err && err.message) || err),
      })
    }
  },
  $apis.requireAuth(),
)
