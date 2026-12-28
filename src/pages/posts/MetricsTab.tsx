// ABA "Métricas e Performance" — mesmo conteúdo do antigo módulo Métricas:
// cards e gráficos com dados reais de ig_account_snapshot / ig_media_cache.
// Valores ausentes viram "—" com aviso (nunca número inventado).
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Loader2, RefreshCw, Info, Info as InfoIcon } from 'lucide-react'
import type { IgData } from '@/hooks/useInstagramData'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

function fmt(value: number | undefined | null): string {
  if (value === undefined || value === null || value <= 0) return '—'
  return value.toLocaleString('pt-BR')
}

export function MetricsTab({
  data,
  loading,
  onRefresh,
}: {
  data: IgData | null
  loading: boolean
  onRefresh: () => void
}) {
  const profile = data?.profile
  const media = data?.media ?? []
  const hasAnyData = !!profile || media.length > 0

  const totals = media.reduce(
    (acc, m) => ({
      likes: acc.likes + (m.likeCount || 0),
      comments: acc.comments + (m.commentsCount || 0),
      views: acc.views + (m.viewCount || 0),
    }),
    { likes: 0, comments: 0, views: 0 },
  )
  const missingMetrics = !profile || profile.followersCount <= 0

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold" style={{ color: BRAND_NAVY }}>
            Métricas e Performance
          </h2>
          <p className="text-sm text-muted-foreground">
            Última sincronização: {data?.lastSync ? data.lastSync.toLocaleString('pt-BR') : '—'}
          </p>
        </div>
        <Button
          onClick={onRefresh}
          disabled={loading}
          variant="outline"
          className="border-[#0A2540] text-[#0A2540] hover:bg-[#0A2540] hover:text-white"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          Atualizar dados
        </Button>
      </div>

      {!hasAnyData && !loading && (
        <Alert>
          <InfoIcon className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Sem dados sincronizados ainda</AlertTitle>
          <AlertDescription>
            Clique em "Atualizar dados" para buscar as métricas reais da conta @autorola.brasil.
          </AlertDescription>
        </Alert>
      )}

      {missingMetrics && hasAnyData && (
        <Alert>
          <Info className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Algumas métricas estão indisponíveis</AlertTitle>
          <AlertDescription>
            A conta @autorola.brasil tem menos de 30 dias, então o Instagram ainda não expõe todos
            os indicadores (ex.: seguidores). Eles aparecem como "—" até ficarem disponíveis.
          </AlertDescription>
        </Alert>
      )}

      {/* Cards de KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Seguidores', value: fmt(profile?.followersCount) },
          { label: 'Publicações', value: fmt(profile?.mediaCount) },
          { label: 'Curtidas (posts sincronizados)', value: fmt(totals.likes) },
          { label: 'Comentários (posts sincronizados)', value: fmt(totals.comments) },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {kpi.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold" style={{ color: BRAND_NAVY }}>
                {kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Gráfico simples de engajamento por post (barras CSS, dados reais) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Interações por post (curtidas + comentários)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {media.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum post sincronizado ainda.</p>
          ) : (
            <div className="space-y-2">
              {media.slice(0, 12).map((m) => {
                const interactions = (m.likeCount || 0) + (m.commentsCount || 0)
                const max = Math.max(
                  ...media.slice(0, 12).map((x) => (x.likeCount || 0) + (x.commentsCount || 0)),
                  1,
                )
                return (
                  <div key={m.id} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground">
                      {m.timestamp ? new Date(m.timestamp).toLocaleDateString('pt-BR') : '—'}
                    </span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${interactions > 0 ? (interactions / max) * 100 : 0}%`,
                          backgroundColor: interactions > 0 ? BRAND_ORANGE : 'transparent',
                        }}
                      />
                    </div>
                    <Badge variant="outline" style={{ borderColor: BRAND_NAVY, color: BRAND_NAVY }}>
                      {interactions > 0 ? interactions.toLocaleString('pt-BR') : '—'}
                    </Badge>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Lista dos posts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Posts recentes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {media.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum post sincronizado ainda.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {media.slice(0, 9).map((m) => (
                <div key={m.id} className="overflow-hidden rounded-[12px] border border-[#E2E8F0]">
                  {m.thumbnailUrl || m.mediaUrl ? (
                    <img
                      src={m.thumbnailUrl || m.mediaUrl}
                      alt={m.caption ? m.caption.slice(0, 60) : 'Post do Instagram'}
                      width={400}
                      height={400}
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-square w-full items-center justify-center text-xs text-white/70"
                      style={{ backgroundColor: BRAND_NAVY }}
                    >
                      Sem imagem
                    </div>
                  )}
                  <div className="grid grid-cols-3 divide-x border-t text-center text-xs">
                    <div className="p-2">
                      <p className="font-bold" style={{ color: BRAND_NAVY }}>
                        {fmt(m.likeCount)}
                      </p>
                      <p className="text-muted-foreground">curtidas</p>
                    </div>
                    <div className="p-2">
                      <p className="font-bold" style={{ color: BRAND_NAVY }}>
                        {fmt(m.commentsCount)}
                      </p>
                      <p className="text-muted-foreground">coment.</p>
                    </div>
                    <div className="p-2">
                      <p className="font-bold" style={{ color: BRAND_NAVY }}>
                        {fmt(m.viewCount)}
                      </p>
                      <p className="text-muted-foreground">views</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
