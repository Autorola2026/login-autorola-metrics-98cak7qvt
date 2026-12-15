// Módulo "Competidores": análise estratégica de contas concorrentes do
// @autorola.brasil. A coleta é MANUAL — a API oficial do Instagram não permite
// ler contas de terceiros. O usuário cadastra até 5 handles, lança os 3 últimos
// posts de cada conta e o app ranqueia por engajamento e gera insights.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from '@/hooks/use-toast'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Plus, Swords, Trash2, Users } from 'lucide-react'
import {
  MAX_COMPETITORS,
  POSTS_PER_COMPETITOR,
  addCompetitor,
  listCompetitors,
  listPosts,
  normalizeHandle,
  removeCompetitor,
  savePosts,
  validateHandle,
  type Competitor,
  type CompetitorPost,
  type CompetitorPostInput,
} from '../services/competitors'
import {
  InsightsSection,
  PostsForm,
  RankingSection,
  buildSummaries,
  emptyPostRow,
  type PostFormRow,
} from './competitors/analysis'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

export default function Competidores() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [competitors, setCompetitors] = useState<Competitor[]>([])
  const [postsByCompetitor, setPostsByCompetitor] = useState<Map<string, CompetitorPost[]>>(
    () => new Map(),
  )
  const [newHandle, setNewHandle] = useState('')
  const [handleError, setHandleError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Competitor | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [forms, setForms] = useState<Record<string, PostFormRow[]>>({})
  const [savingId, setSavingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const comps = await listCompetitors()
      setCompetitors(comps)
      const map = new Map<string, CompetitorPost[]>()
      await Promise.all(
        comps.map(async (c) => {
          const posts = await listPosts(c.id)
          map.set(c.id, posts)
        }),
      )
      setPostsByCompetitor(map)
      setForms((prev) => {
        const next: Record<string, PostFormRow[]> = {}
        for (const c of comps) {
          const existing = prev[c.id]
          if (existing) {
            next[c.id] = existing
            continue
          }
          const saved = map.get(c.id) ?? []
          next[c.id] = Array.from({ length: POSTS_PER_COMPETITOR }, (_, i) => {
            const post = saved[i]
            return post
              ? {
                  published_at: post.published_at.slice(0, 10),
                  post_type: post.post_type,
                  likes: String(post.likes),
                  comments: String(post.comments),
                  caption: post.caption ?? '',
                  url: post.url ?? '',
                }
              : { ...emptyPostRow }
          })
        }
        return next
      })
    } catch (err) {
      console.warn('Competidores: falha ao carregar', err)
      toast({
        title: 'Erro',
        description: 'Não foi possível carregar os concorrentes.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleAdd = async () => {
    const error = validateHandle(newHandle)
    if (error) {
      setHandleError(error)
      return
    }
    setHandleError(null)
    setAdding(true)
    try {
      await addCompetitor(newHandle, user?.id ?? '')
      setNewHandle('')
      toast({
        title: 'Concorrente adicionado',
        description: `@${normalizeHandle(newHandle)} cadastrado.`,
      })
      await load()
    } catch (err) {
      toast({
        title: 'Erro',
        description:
          err instanceof Error ? err.message : 'Não foi possível adicionar o concorrente.',
        variant: 'destructive',
      })
    } finally {
      setAdding(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await removeCompetitor(deleteTarget.id)
      toast({
        title: 'Concorrente removido',
        description: `@${deleteTarget.handle} e seus posts foram excluídos.`,
      })
      setDeleteTarget(null)
      await load()
    } catch (err) {
      toast({
        title: 'Erro',
        description: err instanceof Error ? err.message : 'Não foi possível remover o concorrente.',
        variant: 'destructive',
      })
    } finally {
      setDeleting(false)
    }
  }

  const updateRow = (competitorId: string, index: number, row: PostFormRow) => {
    setForms((prev) => {
      const rows =
        prev[competitorId] ??
        Array.from({ length: POSTS_PER_COMPETITOR }, () => ({ ...emptyPostRow }))
      const next = [...rows]
      next[index] = row
      return { ...prev, [competitorId]: next }
    })
  }

  const handleSavePosts = async (competitor: Competitor) => {
    const rows = forms[competitor.id] ?? []
    const inputs: CompetitorPostInput[] = []
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const touched = row.published_at || row.likes || row.comments
      if (!touched) continue // linha vazia = não lançada neste update
      if (!row.published_at) {
        toast({
          title: `Post ${i + 1} incompleto`,
          description: 'Informe a data de publicação.',
          variant: 'destructive',
        })
        return
      }
      const likes = Number(row.likes || 0)
      const comments = Number(row.comments || 0)
      if (!Number.isFinite(likes) || likes < 0 || !Number.isFinite(comments) || comments < 0) {
        toast({
          title: `Post ${i + 1} incompleto`,
          description: 'Curtidas e comentários devem ser números maiores ou iguais a zero.',
          variant: 'destructive',
        })
        return
      }
      if (row.url && !/^https?:\/\//i.test(row.url)) {
        toast({
          title: `Post ${i + 1} incompleto`,
          description: 'O link do post deve começar com http:// ou https://.',
          variant: 'destructive',
        })
        return
      }
      inputs.push({
        published_at: row.published_at,
        post_type: row.post_type,
        likes: Math.round(likes),
        comments: Math.round(comments),
        caption: row.caption.trim() || undefined,
        url: row.url.trim() || undefined,
      })
    }
    if (inputs.length === 0) {
      toast({
        title: 'Nada para salvar',
        description: 'Preencha ao menos um dos 3 posts antes de clicar em Atualizar.',
        variant: 'destructive',
      })
      return
    }
    setSavingId(competitor.id)
    try {
      await savePosts(competitor.id, inputs)
      toast({
        title: 'Posts atualizados',
        description: `@${competitor.handle}: ${inputs.length} post(s) salvos.`,
      })
      await load()
    } catch (err) {
      toast({
        title: 'Erro',
        description: err instanceof Error ? err.message : 'Não foi possível salvar os posts.',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  const ranked = useMemo(() => {
    const all: { post: CompetitorPost; handle: string; engagement: number }[] = []
    for (const c of competitors) {
      for (const post of postsByCompetitor.get(c.id) ?? []) {
        all.push({ post, handle: c.handle, engagement: post.likes + post.comments })
      }
    }
    all.sort((a, b) => b.engagement - a.engagement)
    return all.map((item, i) => ({ ...item, rank: i + 1 }))
  }, [competitors, postsByCompetitor])

  const summaries = useMemo(
    () => buildSummaries(competitors, postsByCompetitor),
    [competitors, postsByCompetitor],
  )

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho + cadastro de handles */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
            <Swords className="h-4 w-4" aria-hidden="true" />
            Análise de competidores
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Cadastre até {MAX_COMPETITORS} handles de concorrentes e lance manualmente os 3 últimos
            posts de cada conta — a API oficial do Instagram não permite leitura de contas de
            terceiros, então a coleta é manual.
          </p>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault()
              handleAdd()
            }}
          >
            <div className="flex-1 space-y-1">
              <Label htmlFor="new-handle">Handle do concorrente</Label>
              <Input
                id="new-handle"
                value={newHandle}
                onChange={(e) => {
                  setNewHandle(e.target.value)
                  if (handleError) setHandleError(null)
                }}
                placeholder="@blablabla"
                autoComplete="off"
                disabled={competitors.length >= MAX_COMPETITORS}
              />
              {handleError && <p className="text-xs text-red-600">{handleError}</p>}
            </div>
            <Button
              type="submit"
              disabled={adding || competitors.length >= MAX_COMPETITORS}
              style={{ backgroundColor: BRAND_ORANGE, color: '#fff' }}
              className="hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Adicionar
            </Button>
          </form>
          {competitors.length >= MAX_COMPETITORS && (
            <p className="text-xs font-medium" style={{ color: BRAND_ORANGE }}>
              Limite de {MAX_COMPETITORS} concorrentes atingido. Remova um para cadastrar outro.
            </p>
          )}

          {competitors.length === 0 ? (
            <p className="rounded-[12px] border border-dashed border-[#E2E8F0] p-4 text-sm text-muted-foreground">
              Nenhum concorrente cadastrado. Adicione até {MAX_COMPETITORS} handles para começar.
            </p>
          ) : (
            <ul className="space-y-2">
              {competitors.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E2E8F0] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: BRAND_NAVY }}>
                      @{c.handle}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {(postsByCompetitor.get(c.id) ?? []).length} post(s) lançado(s)
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => setDeleteTarget(c)}
                    aria-label={`Remover @${c.handle}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Lançamento manual dos 3 posts de cada concorrente */}
      {competitors.map((c) => (
        <PostsForm
          key={c.id}
          competitor={c}
          rows={
            forms[c.id] ?? Array.from({ length: POSTS_PER_COMPETITOR }, () => ({ ...emptyPostRow }))
          }
          onChange={(index, row) => updateRow(c.id, index, row)}
          onSave={() => handleSavePosts(c)}
          saving={savingId === c.id}
        />
      ))}

      {/* Análise */}
      {competitors.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Users className="h-8 w-8 text-[#64748B]" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Lance manualmente os 3 últimos posts de cada conta para ver a análise.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {ranked.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                Nenhum post lançado ainda. Use os formulários acima para lançar os 3 últimos posts
                de cada concorrente e ver o ranking.
              </CardContent>
            </Card>
          ) : (
            <>
              <RankingSection ranked={ranked} />
              {/* Resumo por concorrente */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
                    Resumo por concorrente
                  </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-left text-xs uppercase tracking-wide text-[#64748B]">
                        <th className="py-2 pr-4 font-semibold">Concorrente</th>
                        <th className="py-2 pr-4 font-semibold">Posts</th>
                        <th className="py-2 pr-4 font-semibold">Média de curtidas</th>
                        <th className="py-2 pr-4 font-semibold">Média de comentários</th>
                        <th className="py-2 pr-4 font-semibold">Engajamento médio</th>
                        <th className="py-2 font-semibold">Melhor tipo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaries.map((s) => (
                        <tr key={s.handle} className="border-b border-[#E2E8F0]/60 last:border-0">
                          <td className="py-2 pr-4 font-semibold" style={{ color: BRAND_NAVY }}>
                            @{s.handle}
                          </td>
                          <td className="py-2 pr-4">{s.posts}</td>
                          <td className="py-2 pr-4">
                            {s.avgLikes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                          </td>
                          <td className="py-2 pr-4">
                            {s.avgComments.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                          </td>
                          <td className="py-2 pr-4 font-bold" style={{ color: BRAND_ORANGE }}>
                            {s.avgEngagement.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                          </td>
                          <td className="py-2">{s.bestType ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
              <InsightsSection summaries={summaries} ranked={ranked} />
            </>
          )}
        </>
      )}

      {/* Confirmação de remoção */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover concorrente?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (
                <>
                  @<strong>{deleteTarget.handle}</strong> e todos os posts lançados para essa conta
                  serão excluídos permanentemente. Essa ação não pode ser desfeita.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={(e) => {
                e.preventDefault()
                confirmDelete()
              }}
            >
              {deleting ? 'Removendo…' : 'Remover'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
