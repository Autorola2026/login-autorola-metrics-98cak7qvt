// Sub-componentes do módulo "Competidores": lançamento manual de posts,
// análise comparativa (ranking + resumo por concorrente) e insights.
import { Heart, MessageCircle, ExternalLink, Trophy } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import {
  POST_TYPE_LABELS,
  type Competitor,
  type CompetitorPost,
  type CompetitorPostType,
} from '../../services/competitors'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

export interface PostFormRow {
  published_at: string
  post_type: CompetitorPostType
  likes: string
  comments: string
  caption: string
  url: string
}

export const emptyPostRow: PostFormRow = {
  published_at: '',
  post_type: 'reels',
  likes: '',
  comments: '',
  caption: '',
  url: '',
}

function timeAgo(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  const days = Math.floor((Date.now() - d.getTime()) / 86400000)
  if (days <= 0) return 'hoje'
  if (days === 1) return 'há 1 dia'
  if (days < 30) return `há ${days} dias`
  const months = Math.floor(days / 30)
  if (months === 1) return 'há 1 mês'
  if (months < 12) return `há ${months} meses`
  const years = Math.floor(months / 12)
  return years === 1 ? 'há 1 ano' : `há ${years} anos`
}

const fmtInt = (n: number) => n.toLocaleString('pt-BR')

/* ---------------- Formulário de lançamento manual ---------------- */

export function PostsForm({
  competitor,
  rows,
  onChange,
  onSave,
  saving,
}: {
  competitor: Competitor
  rows: PostFormRow[]
  onChange: (index: number, row: PostFormRow) => void
  onSave: () => void
  saving: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle
          className="flex flex-wrap items-center justify-between gap-3 text-base"
          style={{ color: BRAND_NAVY }}
        >
          <span>
            Últimos 3 posts de <span className="font-bold">@{competitor.handle}</span>
          </span>
          <button
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-60"
            style={{ backgroundColor: BRAND_ORANGE }}
          >
            {saving ? 'Salvando…' : 'Atualizar'}
          </button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Lançamento manual: preencha os 3 últimos posts da conta (visíveis no perfil do Instagram).
          Ao clicar em Atualizar, os lançamentos anteriores são sobrescritos.
        </p>
        {rows.map((row, i) => (
          <div key={i} className="rounded-[12px] border border-[#E2E8F0] p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Post {i + 1}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={`post-${competitor.id}-${i}-date`}>Data de publicação</Label>
                <Input
                  id={`post-${competitor.id}-${i}-date`}
                  type="date"
                  value={row.published_at}
                  onChange={(e) => onChange(i, { ...row, published_at: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`post-${competitor.id}-${i}-type`}>Tipo de post</Label>
                <Select
                  value={row.post_type}
                  onValueChange={(v) => onChange(i, { ...row, post_type: v as CompetitorPostType })}
                >
                  <SelectTrigger id={`post-${competitor.id}-${i}-type`}>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(POST_TYPE_LABELS) as CompetitorPostType[]).map((t) => (
                      <SelectItem key={t} value={t}>
                        {POST_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`post-${competitor.id}-${i}-likes`}>Curtidas</Label>
                <Input
                  id={`post-${competitor.id}-${i}-likes`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={row.likes}
                  onChange={(e) => onChange(i, { ...row, likes: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`post-${competitor.id}-${i}-comments`}>Comentários</Label>
                <Input
                  id={`post-${competitor.id}-${i}-comments`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={row.comments}
                  onChange={(e) => onChange(i, { ...row, comments: e.target.value })}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor={`post-${competitor.id}-${i}-caption`}>Legenda (opcional)</Label>
                <Input
                  id={`post-${competitor.id}-${i}-caption`}
                  value={row.caption}
                  placeholder="Ex.: Novidades na frota de elétricos"
                  onChange={(e) => onChange(i, { ...row, caption: e.target.value })}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor={`post-${competitor.id}-${i}-url`}>Link do post (opcional)</Label>
                <Input
                  id={`post-${competitor.id}-${i}-url`}
                  type="url"
                  value={row.url}
                  placeholder="https://instagram.com/…"
                  onChange={(e) => onChange(i, { ...row, url: e.target.value })}
                />
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

/* ---------------- Ranking + resumo ---------------- */

export interface RankedPost {
  post: CompetitorPost
  handle: string
  engagement: number
  rank: number
}

export function RankingSection({ ranked }: { ranked: RankedPost[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
          <Trophy className="h-4 w-4" aria-hidden="true" />
          Ranking de engajamento (curtidas + comentários)
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-3 text-xs text-muted-foreground">
          Top 3 destacados em laranja. Dados lançados manualmente pela equipe.
        </p>
        <div className="space-y-2">
          {ranked.map(({ post, handle, engagement, rank }) => {
            const top = rank <= 3
            return (
              <div
                key={post.id}
                className={`flex flex-col gap-2 rounded-[12px] border p-3 sm:flex-row sm:items-center sm:justify-between ${
                  top ? 'border-[#FF5A00]/40 bg-[#FF5A00]/[0.06]' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      top ? 'text-white' : 'text-[#64748B]'
                    }`}
                    style={top ? { backgroundColor: BRAND_ORANGE } : { backgroundColor: '#E2E8F0' }}
                  >
                    {rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: BRAND_NAVY }}>
                      @{handle}
                      {top && (
                        <span
                          className="ml-2 align-middle"
                          role="img"
                          aria-label="melhor desempenho"
                        >
                          🏅
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {POST_TYPE_LABELS[post.post_type]}
                      {post.caption ? ` · ${post.caption}` : ''} · {timeAgo(post.published_at)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-4 sm:gap-5">
                  <span
                    className="inline-flex items-center gap-1 text-sm"
                    style={{ color: BRAND_NAVY }}
                  >
                    <Heart className="h-4 w-4" style={{ color: BRAND_ORANGE }} aria-hidden="true" />
                    {fmtInt(post.likes)}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-sm"
                    style={{ color: BRAND_NAVY }}
                  >
                    <MessageCircle
                      className="h-4 w-4"
                      style={{ color: BRAND_ORANGE }}
                      aria-hidden="true"
                    />
                    {fmtInt(post.comments)}
                  </span>
                  <Badge style={{ backgroundColor: BRAND_NAVY, color: '#fff' }}>
                    {fmtInt(engagement)}
                  </Badge>
                  {post.url && (
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Abrir post no Instagram"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

/* ---------------- Insights estratégicos ---------------- */

export interface CompetitorSummary {
  handle: string
  posts: number
  avgLikes: number
  avgComments: number
  avgEngagement: number
  bestType: string | null
}

function avg(list: number[]): number {
  if (list.length === 0) return 0
  return list.reduce((a, b) => a + b, 0) / list.length
}

export function buildSummaries(
  competitors: Competitor[],
  postsByCompetitor: Map<string, CompetitorPost[]>,
): CompetitorSummary[] {
  return competitors
    .map((c) => {
      const posts = postsByCompetitor.get(c.id) ?? []
      const byType = new Map<CompetitorPostType, number[]>()
      for (const p of posts) {
        const list = byType.get(p.post_type) ?? []
        list.push(p.likes + p.comments)
        byType.set(p.post_type, list)
      }
      let bestType: string | null = null
      let bestAvg = -1
      for (const [type, list] of byType) {
        const a = avg(list)
        if (a > bestAvg) {
          bestAvg = a
          bestType = POST_TYPE_LABELS[type]
        }
      }
      return {
        handle: c.handle,
        posts: posts.length,
        avgLikes: avg(posts.map((p) => p.likes)),
        avgComments: avg(posts.map((p) => p.comments)),
        avgEngagement: avg(posts.map((p) => p.likes + p.comments)),
        bestType,
      }
    })
    .sort((a, b) => b.avgEngagement - a.avgEngagement)
}

export function InsightsSection({
  summaries,
  ranked,
}: {
  summaries: CompetitorSummary[]
  ranked: RankedPost[]
}) {
  const withPosts = summaries.filter((s) => s.posts > 0)
  const insights: string[] = []

  if (withPosts.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Insights estratégicos
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Lance manualmente os 3 últimos posts de cada concorrente para gerar os insights.
          </p>
        </CardContent>
      </Card>
    )
  }

  const leader = withPosts[0]
  insights.push(
    `Concorrente líder em engajamento médio por post: @${leader.handle} (${fmtInt(
      Math.round(leader.avgEngagement),
    )} de engajamento médio, com ${leader.posts} post${leader.posts > 1 ? 's' : ''} lançado${
      leader.posts > 1 ? 's' : ''
    }).`,
  )

  const byTypeAgg = new Map<string, number[]>()
  for (const { post } of ranked) {
    const label = POST_TYPE_LABELS[post.post_type]
    const list = byTypeAgg.get(label) ?? []
    list.push(post.likes + post.comments)
    byTypeAgg.set(label, list)
  }
  let bestGlobalType: { label: string; value: number } | null = null
  for (const [label, list] of byTypeAgg) {
    const a = avg(list)
    if (!bestGlobalType || a > bestGlobalType.value) {
      bestGlobalType = { label, value: a }
    }
  }
  if (bestGlobalType) {
    insights.push(
      `Tipo de post com melhor média geral: ${bestGlobalType.label} (${fmtInt(
        Math.round(bestGlobalType.value),
      )} de engajamento médio).`,
    )
  }

  if (ranked.length >= 3 && ranked[0].engagement > 0) {
    const avgAll = avg(ranked.map((r) => r.engagement))
    if (ranked[0].engagement > avgAll * 1.5) {
      insights.push(
        `O post #1 (@${ranked[0].handle}) tem engajamento ${(
          ranked[0].engagement / Math.max(avgAll, 1)
        ).toFixed(
          1,
        )}x acima da média dos posts lançados — avalie replicar o tema "${ranked[0].post.caption || 'sem legenda registrada'}" (tipo ${POST_TYPE_LABELS[ranked[0].post.post_type]}).`,
      )
    }
  }

  if (withPosts.length > 1) {
    const weakest = withPosts[withPosts.length - 1]
    const gap = leader.avgEngagement - weakest.avgEngagement
    if (gap > 0) {
      insights.push(
        `Gap de engajamento: @${weakest.handle} está ${fmtInt(
          Math.round(gap),
        )} interações atrás do líder @${leader.handle} em média por post — priorize acompanhar essa conta de perto.`,
      )
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
          Insights estratégicos
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {insights.map((text, i) => (
            <li key={i} className="flex gap-2 text-sm" style={{ color: BRAND_NAVY }}>
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: BRAND_ORANGE }}
              />
              {text}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
