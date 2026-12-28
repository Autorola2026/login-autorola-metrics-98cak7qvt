// ABA "Agente de Marketing": chat com o agente NATIVO do Skip Cloud
// (marketing-agent, definido na migration 0006), roteado pelo hook do servidor.
// Propostas de post ([PROPOSTA DE POST]...) viram cartões com botão Aprovar:
// nada é publicado sem clique humano.
import { useEffect, useRef, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Bot, Send, Loader2, User, CalendarClock, Zap } from 'lucide-react'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

export interface AgentProposal {
  idea: string
  caption: string
  hashtags: string
  /** 'agora' ou data/hora AAAA-MM-DD HH:MM */
  schedule: string
  raw: string
}

export function parseProposal(text: string): AgentProposal | null {
  const match = text.match(/\[PROPOSTA DE POST\]([\s\S]*?)\[\/PROPOSTA DE POST\]/)
  if (!match) return null
  const body = match[1]
  const field = (label: string) => {
    const m = body.match(
      new RegExp(`${label}:\\s*([\\s\\S]*?)(?=\\n(?:ideia|legenda|hashtags|agendamento):|$)`, 'i'),
    )
    return m ? m[1].trim() : ''
  }
  return {
    idea: field('ideia'),
    caption: field('legenda'),
    hashtags: field('hashtags'),
    schedule: field('agendamento') || 'agora',
    raw: body.trim(),
  }
}

export function extractCleanReply(text: string): string {
  return text.replace(/\[PROPOSTA DE POST\][\s\S]*?\[\/PROPOSTA DE POST\]/g, '').trim()
}

interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
  proposal?: AgentProposal
  proposalHandled?: boolean
}

export function AgentTab({
  onProposalApproved,
}: {
  onProposalApproved: (p: AgentProposal, schedule: boolean) => void
}) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      content:
        'Olá! Sou o Agente de Marketing da Autorola Brasil. Posso analisar a saúde da conta @autorola.brasil, comparar com os concorrentes cadastrados e sugerir posts para aumentar o engajamento. Quando quiser, proponho um post completo — que só sai com a sua aprovação.',
    },
  ])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages, sending])

  const send = async (text: string) => {
    const clean = text.trim()
    if (!clean || sending) return
    setInput('')
    setMessages((m) => [...m, { role: 'user', content: clean }])
    setSending(true)
    try {
      const res = await fetch('/backend/v1/agent/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token') ?? ''}`,
        },
        body: JSON.stringify({ message: clean }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'O agente não conseguiu responder agora.')
      const reply: string = data?.reply ?? ''
      const proposal = parseProposal(reply)
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: extractCleanReply(reply) || reply, proposal },
      ])
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: err instanceof Error ? err.message : 'O agente não conseguiu responder agora.',
        },
      ])
    } finally {
      setSending(false)
    }
  }

  const approve = (msgIdx: number, schedule: boolean) => {
    const msg = messages[msgIdx]
    if (!msg?.proposal || msg.proposalHandled) return
    setMessages((m) => m.map((x, i) => (i === msgIdx ? { ...x, proposalHandled: true } : x)))
    onProposalApproved(msg.proposal, schedule)
  }

  return (
    <Card className="flex h-[calc(100dvh-230px)] flex-col">
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
          <Bot className="h-5 w-5" style={{ color: BRAND_ORANGE }} aria-hidden="true" />
          Agente de Marketing — Autorola Brasil
          <Badge variant="outline" style={{ borderColor: BRAND_ORANGE, color: BRAND_ORANGE }}>
            propõe · você aprova
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 pt-4">
        <ScrollArea className="min-h-0 flex-1 pr-2">
          <div ref={scrollRef as React.RefObject<HTMLDivElement>} className="space-y-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
              >
                <div
                  className={
                    m.role === 'user'
                      ? 'max-w-[85%] rounded-[12px] rounded-br-[4px] px-3 py-2 text-sm text-white'
                      : 'max-w-[85%] rounded-[12px] rounded-bl-[4px] border border-[#E2E8F0] bg-white px-3 py-2 text-sm'
                  }
                  style={
                    m.role === 'user' ? { backgroundColor: BRAND_NAVY } : { color: BRAND_NAVY }
                  }
                >
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-70">
                    {m.role === 'user' ? (
                      <>
                        <User className="h-3 w-3" aria-hidden="true" /> Você
                      </>
                    ) : (
                      <>
                        <Bot className="h-3 w-3" aria-hidden="true" /> Agente
                      </>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.proposal && (
                    <div className="mt-2 rounded-[10px] border border-[#FF5A00]/40 bg-[#FF5A00]/5 p-2 text-xs">
                      <p className="mb-1 font-semibold" style={{ color: BRAND_ORANGE }}>
                        Proposta de post
                      </p>
                      {m.proposal.idea && (
                        <p>
                          <strong>Ideia:</strong> {m.proposal.idea}
                        </p>
                      )}
                      <p>
                        <strong>Legenda:</strong> {m.proposal.caption}
                      </p>
                      {m.proposal.hashtags && (
                        <p>
                          <strong>Hashtags:</strong> {m.proposal.hashtags}
                        </p>
                      )}
                      <p>
                        <strong>
                          {m.proposal.schedule.toLowerCase() === 'agora'
                            ? 'Publicação:'
                            : 'Agendamento:'}
                        </strong>{' '}
                        {m.proposal.schedule}
                      </p>
                      {m.proposal.schedule.toLowerCase() !== 'agora' && (
                        <p className="mt-1 text-muted-foreground">
                          Nota: para agendar, envie a imagem junto na hora de salvar a programação.
                        </p>
                      )}
                      {!m.proposalHandled ? (
                        <div className="mt-2 flex gap-2">
                          <Button
                            size="sm"
                            className="text-white"
                            style={{ backgroundColor: BRAND_ORANGE }}
                            onClick={() =>
                              approve(i, m.proposal!.schedule.toLowerCase() !== 'agora')
                            }
                          >
                            {m.proposal.schedule.toLowerCase() === 'agora' ? (
                              <>
                                <Zap className="h-3 w-3" aria-hidden="true" /> Aprovar e publicar
                              </>
                            ) : (
                              <>
                                <CalendarClock className="h-3 w-3" aria-hidden="true" /> Aprovar e
                                agendar
                              </>
                            )}
                          </Button>
                        </div>
                      ) : (
                        <p className="mt-2 font-medium text-green-700">
                          ✓ Aprovada — veja no calendário
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Agente pensando…
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pergunte sobre a saúde da conta, concorrentes ou peça uma sugestão de post…"
            aria-label="Mensagem para o Agente de Marketing"
          />
          <Button
            type="submit"
            disabled={sending || !input.trim()}
            className="text-white"
            style={{ backgroundColor: BRAND_ORANGE }}
            aria-label="Enviar mensagem"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
