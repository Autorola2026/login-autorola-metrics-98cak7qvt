import { useMemo, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useInstagramData, type IgMedia } from '../hooks/useInstagramData'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Skeleton } from '../components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import {
  Users,
  Grid3X3,
  Eye,
  UserSearch,
  RefreshCw,
  Instagram,
  TrendingUp,
  Heart,
  MessageCircle,
  ExternalLink,
} from 'lucide-react'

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

const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
}

const mediaTypeLabel = (m: IgMedia) => {
  if (m.media_product_type === 'REELS') return 'Reels'
  if (m.media_type === 'CAROUSEL_ALBUM') return 'Carrossel'
  if (m.media_type === 'VIDEO') return 'Vídeo'
  return 'Feed'
}

export default function Dashboard() {
  const { user } = useAuth()
  const { data, loading, syncing, error, sync } = useInstagramData()
  const [postLimit, setPostLimit] = useState(6)

  const profile = data.profile
  const monthly = profile?.monthly_metrics || {}

  const kpis = useMemo(
    () => [
      {
        label: 'Seguidores',
        value: formatNumber(profile?.followers_count),
        icon: Users,
        color: BRAND_NAVY,
      },
      {
        label: 'Publicações',
        value: formatNumber(profile?.media_count),
        icon: Grid3X3,
        color: BRAND_ORANGE,
      },
      {
        label: 'Visualizações no mês',
        value: monthly.views === undefined ? '—' : formatNumber(monthly.views),
        hint: monthly.views === undefined ? 'sem dados no período' : undefined,
        icon: Eye,
        color: BRAND_NAVY,
      },
      {
        label: 'Visitas ao perfil no mês',
        value: monthly.profile_views === undefined ? '—' : formatNumber(monthly.profile_views),
        hint: monthly.profile_views === undefined ? 'sem dados no período' : undefined,
        icon: UserSearch,
        color: BRAND_ORANGE,
      },
    ],
    [profile, monthly],
  )

  const followerSeries = data.follower_series
  const chartPoints = followerSeries
  const minCount = followerSeries.length
    ? Math.min(...followerSeries.map((p) => p.follower_count))
    : 0
  const maxCount = followerSeries.length
    ? Math.max(...followerSeries.map((p) => p.follower_count))
    : 0

  const visiblePosts = data.media.slice(0, postLimit)

  return (
    <div className="space-y-6">
      {/* Perfil da conta + sincronização */}
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {profile?.profile_picture_url ? (
            <img
              src={profile.profile_picture_url}
              alt={`Foto de perfil de @${profile.username ?? 'autorola.brasil'}`}
              width={64}
              height={64}
              className="h-16 w-16 rounded-full object-cover"
            />
          ) : (
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: BRAND_NAVY }}
            >
              <Instagram className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold" style={{ color: BRAND_NAVY }}>
              {profile?.name ?? '@autorola.brasil'}
            </p>
            <p className="text-sm text-muted-foreground">
              @{profile?.username ?? 'autorola.brasil'}
            </p>
            {profile?.biography && (
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{profile.biography}</p>
            )}
            {profile?.website && (
              <a
                href={profile.website}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-sm underline"
                style={{ color: BRAND_ORANGE }}
              >
                {profile.website}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <Button onClick={sync} disabled={syncing} size="sm" variant="outline">
              <RefreshCw
                className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {syncing ? 'Sincronizando…' : 'Atualizar dados'}
            </Button>
            <p className="text-xs text-muted-foreground">
              Última sincronização: {formatDateTime(data.synced_at)}
            </p>
            <p className="text-xs text-muted-foreground">Fonte: Instagram · @autorola.brasil</p>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Erro</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {kpi.label}
              </CardTitle>
              <kpi.icon className="h-4 w-4" style={{ color: kpi.color }} aria-hidden="true" />
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <>
                  <div className="text-2xl font-bold" style={{ color: BRAND_NAVY }}>
                    {kpi.value}
                  </div>
                  {kpi.hint && <p className="text-xs text-muted-foreground">{kpi.hint}</p>}
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Evolução de seguidores */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            Evolução de seguidores
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : chartPoints.length === 0 ? (
            <p className="text-sm text-muted-foreground">sem dados no período</p>
          ) : (
            <div className="relative h-40 w-full">
              <svg
                viewBox={`0 0 ${Math.max(chartPoints.length - 1, 1)} 100`}
                preserveAspectRatio="none"
                className="h-full w-full"
                role="img"
                aria-label="Gráfico de evolução de seguidores"
              >
                <polyline
                  points={chartPoints
                    .map(
                      (p, i) =>
                        `${i},${100 - ((p.follower_count - minCount) / Math.max(maxCount - minCount, 1)) * 100}`,
                    )
                    .join(' ')}
                  fill="none"
                  stroke={BRAND_ORANGE}
                  strokeWidth="1.5"
                />
                {chartPoints.map((p, i) => (
                  <circle
                    key={p.date}
                    cx={i}
                    cy={
                      100 - ((p.follower_count - minCount) / Math.max(maxCount - minCount, 1)) * 100
                    }
                    r="1.5"
                    fill={BRAND_NAVY}
                  />
                ))}
              </svg>
              <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                {chartPoints.map((p) => (
                  <span key={p.date}>{formatDate(p.date)}</span>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Publicações */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Publicações recentes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : data.media.length === 0 ? (
            <p className="text-sm text-muted-foreground">sem dados no período</p>
          ) : (
            <>
              <div className="space-y-3">
                {visiblePosts.map((post) => (
                  <div key={post.id} className="flex items-center gap-3 rounded-lg border p-3">
                    {post.thumbnail_url || post.media_url ? (
                      <img
                        src={post.thumbnail_url || post.media_url}
                        alt={post.caption ? post.caption.slice(0, 80) : 'Publicação do Instagram'}
                        width={56}
                        height={56}
                        className="h-14 w-14 flex-shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: BRAND_NAVY }}
                      >
                        <Instagram className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-sm font-medium" style={{ color: BRAND_NAVY }}>
                        {post.caption || 'Sem legenda'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(post.timestamp)} · {mediaTypeLabel(post)}
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-4 text-sm">
                      <span className="inline-flex items-center gap-1">
                        <Heart
                          className="h-4 w-4"
                          style={{ color: BRAND_ORANGE }}
                          aria-hidden="true"
                        />
                        {formatNumber(post.like_count)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle
                          className="h-4 w-4"
                          style={{ color: BRAND_ORANGE }}
                          aria-hidden="true"
                        />
                        {formatNumber(post.comments_count)}
                      </span>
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
                  </div>
                ))}
              </div>
              {data.media.length > postLimit && (
                <div className="mt-4 text-center">
                  <Button variant="ghost" size="sm" onClick={() => setPostLimit((l) => l + 6)}>
                    Ver mais
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        Bem-vindo, {user?.name || user?.email} · dados reais do Instagram @autorola.brasil
      </p>
    </div>
  )
}
