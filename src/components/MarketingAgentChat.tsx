import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Bot, X } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { AgentTab, type AgentProposal } from '@/pages/posts/AgentTab'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

/**
 * Botão flutuante GLOBAL do Agente de Marketing + painel de chat em diálogo.
 * Visível em todas as telas autenticadas (montado dentro do Layout).
 * Compartilha o mesmo hook de aprovação: propostas aprovadas dentro do diálogo
 * notificam a página Posts via callback (quando aberta) ou apenas confirmam.
 */
export function MarketingAgentChat() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()

  if (!user) return null

  return (
    <>
      {/* Botão flutuante */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir Agente de Marketing"
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A00]"
        style={{ backgroundColor: BRAND_ORANGE }}
      >
        <Bot className="h-6 w-6" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[80dvh] max-w-lg flex-col overflow-hidden p-0 sm:rounded-[16px]">
          <DialogHeader className="sr-only">
            <DialogTitle>Chat com o Agente de Marketing</DialogTitle>
            <DialogDescription>
              Converse com o agente sobre a saúde da conta e propostas de post.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span
              className="flex items-center gap-2 text-sm font-semibold"
              style={{ color: BRAND_NAVY }}
            >
              <Bot className="h-4 w-4" style={{ color: BRAND_ORANGE }} aria-hidden="true" />
              Agente de Marketing
            </span>
            <button
              type="button"
              aria-label="Fechar chat"
              onClick={() => setOpen(false)}
              className="rounded-full p-1 hover:bg-[#F5F7FA] focus-visible:outline-2 focus-visible:outline-[#FF5A00]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4">
            <AgentTab
              onProposalApproved={() => {
                /* dentro do diálogo global: usuário vê o ✓ no cartão */
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
