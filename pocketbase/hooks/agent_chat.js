///
// Chat com o agente NATIVO "marketing-agent" (definido na migration 0006).
// A rota autentica pelo token do PocketBase (mesmo authStore do client) e
// repassa a mensagem ao agente via $ai.agent('marketing-agent').chat().
// O agente NÃO publica nada sozinho: propostas viram cartões que o usuário
// aprova na interface — a publicação real passa por /backend/v1/posts/publish.
routerAdd(
  'POST',
  '/backend/v1/agent/chat',
  (e) => {
    if (!e.auth || !e.auth.id) return e.unauthorizedError('Faça login para conversar com o agente')

    const body = e.requestInfo().body || {}
    const message = String(body.message || '').trim()
    if (!message) return e.badRequestError('Escreva uma mensagem para o agente')

    try {
      const agent = $ai.agent('marketing-agent')
      const reply = agent.chat(message, {
        user: e.auth.id,
      })
      const text = typeof reply === 'string' ? reply : (reply && reply.text) || ''
      return e.json(200, { reply: text })
    } catch (err) {
      console.error('agent/chat falhou', err && (err.message || err))
      return e.json(502, {
        error: 'O agente não conseguiu responder agora. Tente novamente em instantes.',
        detail: String((err && err.message) || err),
      })
    }
  },
  $apis.requireAuth(),
)
