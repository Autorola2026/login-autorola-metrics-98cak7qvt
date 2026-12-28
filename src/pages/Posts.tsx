// Página "Posts" (antigo módulo Métricas): 4 abas internas.
import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useInstagramData } from '@/hooks/useInstagramData'
import { useRealtime } from '@/hooks/use-realtime'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { QuickPostTab } from '@/pages/posts/QuickPostTab'
import { CalendarTab } from '@/pages/posts/CalendarTab'
import { MetricsTab } from '@/pages/posts/MetricsTab'
import { AgentTab, type AgentProposal } from '@/pages/posts/AgentTab'
import { listScheduledPosts, type ScheduledPost } from '@/services/scheduledPosts'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

const TABS = [
  { value: 'rapido', label: 'Post rápido' },
  { value: 'calendario', label: 'Calendário de posts' },
  { value: 'metricas', label: 'Métricas e Performance' },
  { value: 'agente', label: 'Agente de Marketing' },
]

export default function Posts() {
  const { user } = useAuth()
  const { toast } = useToast()
  const ig = useInstagramData()
  const [posts, setPosts] = useState<ScheduledPost[]>([])
  const [tab, setTab] = useState('rapido')
  const [prefill, setPrefill] = useState<{ caption: string; hashtags: string } | null>(null)

  const loadPosts = async () => {
    try {
      setPosts(await listScheduledPosts())
    } catch {
      // Sem quebrar a página — o calendário apenas fica vazio.
    }
  }

  useEffect(() => {
    loadPosts()
  }, [])

  useRealtime('scheduled_posts', () => {
    loadPosts()
  })

  const onTabChange = (v: string) => {
    setTab(v)
    if (v === 'calendario') loadPosts()
  }

  // Aprovação de proposta do agente (aba 4): nada sai sem o clique humano.
  // A imagem é sempre anexada pelo usuário (o agente não produz arquivo),
  // então a aprovação pré-preenche o formulário certo e confirma via toast.
  const handleProposal = (p: AgentProposal, schedule: boolean) => {
    if (schedule) {
      setPrefill({ caption: [p.caption, p.hashtags].filter(Boolean).join('\n\n'), hashtags: '' })
      setTab('calendario')
      toast({
        title: 'Proposta aprovada',
        description:
          'A legenda já está no calendário. Escolha a imagem, a data e confirme o agendamento.',
      })
    } else {
      setPrefill({ caption: p.caption, hashtags: p.hashtags })
      setTab('rapido')
      toast({
        title: 'Proposta aprovada',
        description: 'Conteúdo enviado ao Post rápido. Anexe a imagem e clique em Publicar.',
      })
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: BRAND_NAVY }}>
          Posts
        </h1>
        <p className="text-sm text-muted-foreground">
          Publique, agende, acompanhe a performance e converse com o Agente de Marketing — tudo pela
          conta real @autorola.brasil.
        </p>
      </div>

      <Tabs value={tab} onValueChange={onTabChange} className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-[12px] bg-[#F5F7FA] p-1">
          {TABS.map((t) => (
            <TabsTrigger
              key={t.value}
              value={t.value}
              className={cn(
                'rounded-[10px] px-3 py-1.5 text-sm font-medium',
                tab === t.value ? 'text-white' : 'text-[#0A2540]',
              )}
              style={tab === t.value ? { backgroundColor: BRAND_NAVY } : undefined}
            >
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="rapido">
          <QuickPostTab prefill={prefill} />
        </TabsContent>
        <TabsContent value="calendario">
          <CalendarTab
            posts={posts}
            onChanged={loadPosts}
            prefill={prefill}
            createdBy={user?.id ?? ''}
          />
        </TabsContent>
        <TabsContent value="metricas">
          <MetricsTab
            data={ig.data}
            loading={ig.loading || ig.syncing}
            onRefresh={async () => {
              await ig.sync()
              toast({
                title: 'Dados atualizados',
                description: 'Sincronização com o Instagram concluída.',
              })
            }}
          />
        </TabsContent>
        <TabsContent value="agente">
          <AgentTab onProposalApproved={handleProposal} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
