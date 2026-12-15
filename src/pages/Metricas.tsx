import { useMemo, useState } from 'react'
import { useInstagramData, type IgMedia } from '../hooks/useInstagramData'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Skeleton } from '../components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { BarChart3, Eye, Heart, MessageCircle, Instagram, ExternalLink } from 'lucide-react'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

const formatNumber = (value: number | null | undefined) =>
  typeof value === 'number' && isFinite(value) ? value.toLocaleString('pt-BR') : '—'

const formatDate = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const mediaTypeLabel = (m: IgMedia) => {
  if (m.media_product_type === 'REELS') return 'Reels'
  if (m.media_type === 'CAROUSEL_ALBUM') return 'Carrossel'
  if (m.media_type === 'VIDEO') return 'Vídeo'
  return 'Feed'
}

interface MetricRow {
  label: string
  icon: typeof Eye
  get: (m: IgMedia) => number | null
}

const METRIC_ROWS: MetricRow[] = [
  { label: 'Curtidas', icon: Heart, get: (m) => m.like_count },
  { label: 'Comentários', icon: MessageCircle, get: (m) => m.comments_count },
]

export default function Metricas() {
  const { data, loading, error } = useInstagramData()
  const [limit, setLimit] = useState(8)

  const posts = data.media.slice(0, limit)

  const totals = useMemo(() => {
    let likes = 0
    let comments = 0
    let counted = false
    for (const m of data.media) {
      if (m.like_count !== null) {
        likes += m.like_count
        counted = true
      }
      if (m.comments_count !== null) {
        comments += m.comments_count
        counted = true
      }
    }
    return { likes, comments, counted }
  }, [data.media])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Métricas por publicação
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Últimas publicações de @autorola.brasil com os números reais retornados pela API do
            Instagram.
          </p>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Erro</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            sem dados no período
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <Card key={post.id}>
              <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
                {post.thumbnail_url || post.media_url ? (
                  <img
                    src={post.thumbnail_url || post.media_url}
                    alt={post.caption ? post.caption.slice(0, 80) : 'Publicação do Instagram'}
                    width={64}
                    height={64}
                    className="h-16 w-16 flex-shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <div
                    className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: BRAND_NAVY }}
                  >
                    <Instagram className="h-7 w-7" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium" style={{ color: BRAND_NAVY }}>
                    {post.caption || 'Sem legenda'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDate(post.timestamp)} · {mediaTypeLabel(post)}
                  </p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-4">
                  {METRIC_ROWS.map((row) => {
                    const value = row.get(post)
                    return (
                      <span
                        key={row.label}
                        className="inline-flex items-center gap-1 text-sm"
                        title={value === null ? 'sem dados no período' : undefined}
                      >
                        <row.icon
                          className="h-4 w-4"
                          style={{ color: BRAND_ORANGE }}
                          aria-hidden="true"
                        />
                        {formatNumber(value)}
                      </span>
                    )
                  })}
                  {post.permalink && (
                    <a
                      href={post.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Abrir publicação no Instagram"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {data.media.length > limit && (
            <div className="text-center">
              <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 6)}>
                Ver mais
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Resumo agregado */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Resumo das publicações listadas
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">Publicações</p>
            <p className="text-2xl font-bold" style={{ color: BRAND_NAVY }}>
              {formatNumber(data.media.length)}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Curtidas (soma)</p>
            <p className="text-2xl font-bold" style={{ color: BRAND_NAVY }}>
              {totals.counted ? formatNumber(totals.likes) : '—'}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Comentários (soma)</p>
            <p className="text-2xl font-bold" style={{ color: BRAND_NAVY }}>
              {totals.counted ? formatNumber(totals.comments) : '—'}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
