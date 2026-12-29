///
// Criação de posts agendados via rota autenticada do servidor
// (POST /backend/v1/posts/schedule), usada pela aba Calendário.
//
// Por que rota em vez de createRule multipart: o PocketBase (versão do Skip
// Cloud) rejeita o POST multipart da origem cruzada com 400 "Failed to create
// record" antes de avaliar o payload — o log de requests mostra o 400 sem
// detalhe no cliente. Pela rota o JSON (base64) passa sem multipart e os erros
// reais voltam em pt-BR (err.response.detail no cliente).
//
// Regra do JSVM: cada callback roda num pool de VM separado — TODA a lógica
// (constantes e funções inclusas) fica inline no callback.
routerAdd(
  'POST',
  '/backend/v1/posts/schedule',
  (e) => {
    if (!e.auth || !e.auth.id) return e.unauthorizedError('Faça login para agendar posts')

    const form = e.requestInfo().body || {}
    const caption = String(form.caption || '').trim()
    const hashtags = String(form.hashtags || '').trim()
    const scheduledAt = String(form.scheduled_at || '').trim()
    const origin = String(form.origin || 'manual')
    if (!caption) return e.badRequestError('A descrição do post é obrigatória')
    if (!scheduledAt) return e.badRequestError('Escolha a data e o horário da publicação')

    // A imagem chega como data URL base64 (padrão das rotas JSVM).
    const imageB64 = String(form.image || '').trim()
    if (!imageB64 || imageB64.indexOf('base64,') === -1) {
      return e.badRequestError('Envie uma imagem para agendar o post')
    }
    const b64Data = imageB64.slice(imageB64.indexOf('base64,') + 7)
    const ext = imageB64.startsWith('data:image/png')
      ? 'png'
      : imageB64.startsWith('data:image/webp')
        ? 'webp'
        : 'jpg'

    try {
      const bytes = Buffer.from(b64Data, 'base64') // fileFromBytes quer bytes, não base64
      const imageFile = $filesystem.fileFromBytes(bytes, 'upload.' + ext)
      const col = $app.findCollectionByNameOrId('scheduled_posts')
      const rec = new Record(col)
      rec.set('caption', caption)
      rec.set('hashtags', hashtags)
      rec.set('origin', origin === 'ai' ? 'ai' : 'manual')
      rec.set('status', 'pending')
      rec.set('scheduled_at', scheduledAt)
      rec.set('created_by', e.auth.id)
      rec.set('image', imageFile)
      $app.save(rec)
      return e.json(200, { ok: true, id: rec.id })
    } catch (err) {
      console.error('posts/schedule: falhou', err && (err.message || err))
      return e.json(400, {
        code: 400,
        message: 'Não foi possível salvar o agendamento',
        detail: String((err && err.message) || err),
      })
    }
  },
  $apis.requireAuth(),
)
