///
// Hook para buscar e re-sincronizar os dados REAIS do Instagram @autorola.brasil
// do backend (rotas /backend/v1/instagram/*). Nunca fala com a API do Instagram
// diretamente.
import { useCallback, useEffect, useState } from 'react'
import pb from '../lib/pocketbase/client'

export interface IgProfile {
  id?: string
  username?: string
  name?: string
  biography?: string
  website?: string
  followers_count?: number
  follows_count?: number
  media_count?: number
  profile_picture_url?: string
  account_type?: string
  monthly_metrics?: Record<string, number | null>
}

export interface IgMedia {
  id: string
  caption: string
  media_type: string
  media_product_type: string
  media_url: string
  thumbnail_url: string
  permalink: string
  timestamp: string
  like_count: number | null
  comments_count: number | null
}

export interface IgFollowerPoint {
  date: string
  follower_count: number
}

export interface IgData {
  profile: IgProfile | null
  media: IgMedia[]
  follower_series: IgFollowerPoint[]
  synced_at: string | null
}

const emptyData: IgData = { profile: null, media: [], follower_series: [], synced_at: null }

export function useInstagramData() {
  const [data, setData] = useState<IgData>(emptyData)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await pb.send('/backend/v1/instagram/data', { method: 'GET' })
      setData({
        profile: res?.profile ?? null,
        media: Array.isArray(res?.media) ? res.media : [],
        follower_series: Array.isArray(res?.follower_series) ? res.follower_series : [],
        synced_at: res?.synced_at ?? null,
      })
    } catch (err) {
      console.warn('useInstagramData: falha ao carregar', err)
      setError('Não foi possível carregar os dados do Instagram.')
    } finally {
      setLoading(false)
    }
  }, [])

  const sync = useCallback(async () => {
    setSyncing(true)
    setError(null)
    try {
      await pb.send('/backend/v1/instagram/sync', { method: 'POST' })
      await load()
      return true
    } catch (err) {
      console.warn('useInstagramData: falha ao sincronizar', err)
      setError('Não foi possível sincronizar com o Instagram.')
      return false
    } finally {
      setSyncing(false)
    }
  }, [load])

  useEffect(() => {
    load()
  }, [load])

  return { data, loading, syncing, error, sync, reload: load }
}
