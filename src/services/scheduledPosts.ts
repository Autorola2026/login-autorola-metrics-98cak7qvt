// Serviço dos posts agendados (collection `scheduled_posts`).
// Um post agendado é publicado de verdade pelo cron do servidor
// (pocketbase/hooks/posts_publish.js) quando a data/hora chega.
import pb from '../lib/pocketbase/client'
import type { RecordModel } from 'pocketbase'

export type PostOrigin = 'manual' | 'ai'
export type PostStatus = 'pending' | 'published' | 'failed'

export interface ScheduledPost {
  id: string
  image: string
  caption: string
  hashtags: string
  /** Data/hora agendada (ISO, UTC, como o PocketBase grava). */
  scheduled_at: string
  origin: PostOrigin
  status: PostStatus
  error_message?: string
  ig_media_id?: string
  ig_permalink?: string
  published_at?: string
  created: string
  updated: string
}

export const ORIGIN_LABELS: Record<PostOrigin, string> = {
  manual: 'Manual',
  ai: 'Agente IA',
}

export function fileUrl(post: ScheduledPost, thumb = ''): string {
  return pb.files.getUrl(post as unknown as RecordModel, post.image, thumb ? { thumb } : {})
}

export async function listScheduledPosts(): Promise<ScheduledPost[]> {
  const records = await pb.collection('scheduled_posts').getFullList({
    sort: '-scheduled_at',
  })
  return records.map(mapPost)
}

// Os records do SDK JS do PocketBase são objetos puros (sem .get()).
// Datas voltam como "YYYY-MM-DD HH:MM:SS.SSSZ" — normaliza para ISO com "T"
// para o new Date() funcionar em todos os browsers (Safari incluído).
function mapPost(r: RecordModel): ScheduledPost {
  return {
    id: r.id,
    image: (r.image as string) ?? '',
    caption: (r.caption as string) ?? '',
    hashtags: (r.hashtags as string) ?? '',
    scheduled_at: isoDate(r.scheduled_at),
    origin: (r.origin as PostOrigin) || 'manual',
    status: (r.status as PostStatus) || 'pending',
    error_message: (r.error_message as string) || undefined,
    ig_media_id: (r.ig_media_id as string) || undefined,
    ig_permalink: (r.ig_permalink as string) || undefined,
    published_at: isoDate(r.published_at) || undefined,
    created: isoDate(r.created),
    updated: isoDate(r.updated),
  }
}

function isoDate(v: unknown): string {
  const s = typeof v === 'string' ? v : ''
  return s ? s.replace(' ', 'T') : ''
}

/**
 * Cria uma programação via rota do servidor (POST /backend/v1/posts/schedule).
 * A imagem vai como data URL base64 — o PocketBase rejeita o POST multipart
 * direto na collection com 400 "Failed to create record" (CORS de upload).
 */
export async function schedulePost(input: {
  image: File
  caption: string
  hashtags: string
  scheduledAtLocal: string
  origin: PostOrigin
}): Promise<void> {
  const dataUrl = await fileToDataUrl(input.image)
  try {
    await pb.send('/backend/v1/posts/schedule', {
      method: 'POST',
      body: {
        image: dataUrl,
        caption: input.caption,
        hashtags: input.hashtags,
        scheduled_at: input.scheduledAtLocal.slice(0, 19),
        origin: input.origin,
      },
    })
  } catch (err) {
    throw new Error(serverErrorMessage(err, 'Não foi possível salvar o agendamento.'))
  }
}

/** Converte o File escolhido pelo usuário em data URL (base64). */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
    reader.readAsDataURL(file)
  })
}

/**
 * Mensagem de erro em pt-BR a partir de uma falha de rota do servidor:
 * o detalhe real (err.response.detail/message) tem prioridade.
 */
export function serverErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const res = (err as { response?: { detail?: unknown; message?: unknown; error?: unknown } })
      .response
    const detail = typeof res?.detail === 'string' ? res.detail : ''
    const message = typeof res?.message === 'string' ? res.message : ''
    const legacy = typeof res?.error === 'string' ? res.error : ''
    const text = [detail, message].filter(Boolean).join(' — ')
    if (text) return text
    if (legacy) return legacy
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

/** Cancela/exclui uma programação pendente (ou qualquer registro próprio). */
export async function deleteScheduledPost(id: string): Promise<void> {
  await pb.collection('scheduled_posts').delete(id)
}

/**
 * Converte "YYYY-MM-DDTHH:MM" (digitado pelo usuário, horário local) para o
 * mesmo instante em "YYYY-MM-DD HH:MM:SS" no UTC — o formato que o PocketBase
 * grava e o cron compara.
 */
export function localToUtcIso(local: string): string {
  const d = new Date(local)
  if (isNaN(d.getTime())) throw new Error('Data/hora inválida.')
  return d.toISOString().slice(0, 19).replace('T', ' ')
}

/** Rótulo "dd/mm/aaaa às HH:MM" a partir de um ISO do banco. */
export function formatScheduleLabel(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
