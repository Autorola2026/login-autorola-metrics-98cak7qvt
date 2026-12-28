// Dados do RELATÓRIO (resumo executivo) — 100% do banco real:
// ig_account_snapshot + ig_media_cache + competitors/competitor_posts.
// Nada é calculado ou preenchido fora dessas collections; sem dados no período
// o valor vem como null e a tela/exportação mostram "—".
import pb from '../lib/pocketbase/client'
// Os records do SDK JS do PocketBase são objetos puros (sem .get()).
import type { RecordModel } from 'pocketbase'
import type { CompetitorPostType } from './competitors'
import { POST_TYPE_LABELS } from './competitors'

export interface ReportKpi {
  label: string
  value: number | null
  hint?: string
}

export interface ReportTopPost {
  id: string
  caption: string
  timestamp: string
  media_type: string
  media_product_type: string
  likes: number | null
  comments: number | null
  engagement: number | null
  permalink: string
}

export interface ReportCompetitorRow {
  handle: string
  posts: number
  avg_engagement: number | null
  gap: number | null // em relação à média do @autorola.brasil no período (posts reais)
}

export interface ReportData {
  period_start: string
  period_end: string
  synced_at: string | null
  account: {
    username: string
    name: string
    followers: number | null
    media_count: number | null
  } | null
  kpis: ReportKpi[]
  top_posts: ReportTopPost[]
  competitor_ranking: {
    handle: string
    post_type: string
    published_at: string
    likes: number
    comments: number
    engagement: number
    caption: string
  }[]
  competitor_rows: ReportCompetitorRow[]
  competitor_posts_available: number
}

function eng(m: { like_count: number | null; comments_count: number | null }): number | null {
  if (m.like_count === null && m.comments_count === null) return null
  return (m.like_count ?? 0) + (m.comments_count ?? 0)
}

export async function loadReport(periodStart: Date, periodEnd: Date): Promise<ReportData> {
  const startIso = periodStart.toISOString().replace('T', ' ').slice(0, 19)
  const endIso = periodEnd.toISOString().replace('T', ' ').slice(0, 19)

  const [snapshots, media, competitors, compPosts] = await Promise.all([
    pb.collection('ig_account_snapshot').getList(1, 1, { sort: '-synced_at' }),
    pb.collection('ig_media_cache').getFullList({
      filter: `timestamp >= "${startIso}" && timestamp <= "${endIso}"`,
      sort: '-timestamp',
    }),
    pb.collection('competitors').getFullList({ sort: 'handle' }),
    pb.collection('competitor_posts').getFullList({
      filter: `published_at >= "${startIso}" && published_at <= "${endIso}"`,
      sort: '-published_at',
    }),
  ])

  const snap = snapshots.items[0]
  const payload = snap ? safeParse(snap.payload) : null

  const account = snap
    ? {
        username: snap.username || '',
        name: snap.name || '',
        followers: numOrNull(snap.followers_count),
        media_count: numOrNull(snap.media_count),
      }
    : null

  const periodDays = Math.max(
    1,
    Math.round((periodEnd.getTime() - periodStart.getTime()) / 86400000),
  )

  const withEng = media
    .map((m) => ({
      id: m.ig_media_id || m.id,
      caption: m.caption || '',
      timestamp: m.timestamp || '',
      media_type: m.media_type || '',
      media_product_type: m.media_product_type || '',
      likes: numOrNull(m.like_count),
      comments: numOrNull(m.comments_count),
      engagement: eng({
        like_count: numOrNull(m.like_count),
        comments_count: numOrNull(m.comments_count),
      }),
      permalink: m.permalink || '',
    }))
    .sort((a, b) => (b.engagement ?? -1) - (a.engagement ?? -1))

  const totalLikes = sum(media.map((m) => numOrNull(m.like_count)))
  const totalComments = sum(media.map((m) => numOrNull(m.comments_count)))
  const totalReach = sum(media.map((m) => numOrNull(m.view_count)))
  const totalSaves = sum(media.map((m) => numOrNull(m.saved_count)))
  const totalShares = sum(media.map((m) => numOrNull(m.shares_count)))

  const kpis: ReportKpi[] = [
    { label: 'Seguidores (atual)', value: account?.followers ?? null },
    { label: 'Publicações no período', value: media.length || null },
    { label: 'Curtidas no período', value: totalLikes },
    { label: 'Comentários no período', value: totalComments },
    { label: 'Alcance (views) no período', value: totalReach, hint: 'quando disponível na API' },
    { label: 'Salvamentos no período', value: totalSaves, hint: 'quando disponível na API' },
    { label: 'Compartilhamentos no período', value: totalShares, hint: 'quando disponível na API' },
    {
      label: 'Engajamento médio por post',
      value: media.length ? sum(withEng.map((p) => p.engagement)) / media.length : null,
    },
    {
      label: 'Publicações do @autorola.brasil no período (média/dia)',
      value: media.length ? +(media.length / periodDays).toFixed(2) : null,
    },
  ]

  // Comparativo de concorrentes: ranking por engajamento + gap p/ a média da marca
  const brandAvg = media.length ? sum(withEng.map((p) => p.engagement)) / media.length : null

  const byComp = new Map<string, RecordModel[]>()
  const compById = new Map<string, RecordModel>()
  for (const c of competitors) compById.set(c.id, c)
  for (const p of compPosts) {
    const list = byComp.get(p.competitor) ?? []
    list.push(p)
    byComp.set(p.competitor, list)
  }

  const competitor_rows: ReportCompetitorRow[] = competitors.map((c) => {
    const posts = byComp.get(c.id) ?? []
    const engs = posts.map((p) => (p.likes ?? 0) + (p.comments ?? 0))
    return {
      handle: c.handle,
      posts: posts.length,
      avg_engagement: engs.length ? engs.reduce((a, b) => a + b, 0) / engs.length : null,
      gap:
        engs.length && brandAvg !== null
          ? engs.reduce((a, b) => a + b, 0) / engs.length - brandAvg
          : null,
    }
  })

  const competitor_ranking = compPosts
    .map((p) => {
      const comp = compById.get(p.competitor)
      const likes = p.likes ?? 0
      const comments = p.comments ?? 0
      return {
        handle: comp?.handle ?? '—',
        post_type: POST_TYPE_LABELS[(p.post_type as CompetitorPostType) ?? 'foto'] ?? 'Foto',
        published_at: p.published_at || '',
        likes,
        comments,
        engagement: likes + comments,
        caption: p.caption || '',
      }
    })
    .sort((a, b) => b.engagement - a.engagement)

  return {
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    synced_at: snap ? snap.synced_at : null,
    account,
    kpis,
    top_posts: withEng.slice(0, 5),
    competitor_ranking,
    competitor_rows,
    competitor_posts_available: compPosts.length,
  }
}

function safeParse(v: unknown): Record<string, unknown> | null {
  if (!v) return null
  if (typeof v === 'object') return v as Record<string, unknown>
  try {
    return JSON.parse(String(v))
  } catch {
    return null
  }
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return isFinite(n) ? n : null
}

function sum(list: (number | null)[]): number | null {
  const vals = list.filter((v): v is number => v !== null)
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null
}
