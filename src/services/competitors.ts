// Serviço de dados do módulo "Competidores": leitura/escrita direta nas
// collections `competitors` e `competitor_posts` do PocketBase. A coleta é
// MANUAL (a API oficial do Instagram não permite ler contas de terceiros),
// então o app só organiza e analisa o que o usuário lançar.
//
// Os records do SDK JS do PocketBase são objetos puros (sem .get()).
import pb from '../lib/pocketbase/client'
import type { RecordModel } from 'pocketbase'

export interface Competitor {
  id: string
  handle: string
  note?: string
  created: string
  updated: string
}

export type CompetitorPostType = 'reels' | 'carrossel' | 'foto' | 'video'

export const POST_TYPE_LABELS: Record<CompetitorPostType, string> = {
  reels: 'Reels',
  carrossel: 'Carrossel',
  foto: 'Foto',
  video: 'Vídeo',
}

export interface CompetitorPost {
  id: string
  competitor: string
  published_at: string
  post_type: CompetitorPostType
  likes: number
  comments: number
  caption?: string
  url?: string
  created: string
  updated: string
}

/** Dados que o formulário envia ao salvar um post (sem id/created). */
export interface CompetitorPostInput {
  published_at: string
  post_type: CompetitorPostType
  likes: number
  comments: number
  caption?: string
  url?: string
}

export const MAX_COMPETITORS = 5
export const POSTS_PER_COMPETITOR = 3

/** Normaliza "@blablabla " → "blablabla" (sem arroba, sem espaços, minúsculo). */
export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase()
}

/** Handle válido: letras, números, ponto e underline, 2 a 30 caracteres. */
const HANDLE_PATTERN = /^[a-z0-9._]{2,30}$/

export function validateHandle(raw: string): string | null {
  const handle = normalizeHandle(raw)
  if (!handle) return 'Informe o handle do concorrente.'
  if (!HANDLE_PATTERN.test(handle)) {
    return 'Handle inválido. Use apenas letras, números, ponto e underline (2 a 30 caracteres).'
  }
  return null
}

export async function listCompetitors(): Promise<Competitor[]> {
  const records = await pb.collection('competitors').getFullList({
    sort: '-created',
  })
  return records.map((r) => ({
    id: r.id,
    handle: (r.handle as string) ?? '',
    note: (r.note as string) || undefined,
    created: (r.created as string) ?? '',
    updated: (r.updated as string) ?? '',
  }))
}

export async function listPosts(competitorId?: string): Promise<CompetitorPost[]> {
  const records = await pb.collection('competitor_posts').getFullList({
    sort: '-published_at',
    ...(competitorId ? { filter: `competitor = "${competitorId}"` } : {}),
  })
  return records.map(mapPost)
}

function mapPost(r: RecordModel): CompetitorPost {
  return {
    id: r.id,
    competitor: (r.competitor as string) ?? '',
    published_at: (r.published_at as string) ?? '',
    post_type: (r.post_type as CompetitorPostType) || 'foto',
    likes: Number(r.likes ?? 0),
    comments: Number(r.comments ?? 0),
    caption: (r.caption as string) || undefined,
    url: (r.url as string) || undefined,
    created: (r.created as string) ?? '',
    updated: (r.updated as string) ?? '',
  }
}

export async function addCompetitor(
  rawHandle: string,
  userId: string,
  note?: string,
): Promise<Competitor> {
  const handle = normalizeHandle(rawHandle)

  // Duplicata: valida no cliente para uma mensagem amigável (o banco tem
  // índice único como garantia final).
  const existing = await listCompetitors()
  if (existing.length >= MAX_COMPETITORS) {
    throw new Error(`Limite de ${MAX_COMPETITORS} concorrentes atingido.`)
  }
  if (existing.some((c) => c.handle === handle)) {
    throw new Error(`O concorrente @${handle} já está cadastrado.`)
  }

  const record = await pb.collection('competitors').create({
    handle,
    note: note || undefined,
    created_by: userId,
  })
  return {
    id: record.id,
    handle: (record.handle as string) ?? handle,
    note: (record.note as string) || undefined,
    created: (record.created as string) ?? '',
    updated: (record.updated as string) ?? '',
  }
}

export async function removeCompetitor(id: string): Promise<void> {
  await pb.collection('competitors').delete(id)
}

/**
 * Salva os lançamentos de um concorrente: sobrescreve os posts anteriores
 * (regra do módulo — o lançamento é sempre "os 3 últimos posts").
 */
export async function savePosts(
  competitorId: string,
  inputs: CompetitorPostInput[],
): Promise<CompetitorPost[]> {
  const previous = await listPosts(competitorId)
  for (const post of previous) {
    await pb.collection('competitor_posts').delete(post.id)
  }
  const created: CompetitorPost[] = []
  for (const input of inputs) {
    const record = await pb.collection('competitor_posts').create({
      competitor: competitorId,
      published_at: input.published_at,
      post_type: input.post_type,
      likes: input.likes,
      comments: input.comments,
      caption: input.caption || undefined,
      url: input.url || undefined,
    })
    created.push(mapPost(record))
  }
  return created
}
