// Aba Relatórios — resumo executivo com dados REAIS do banco
// (ig_account_snapshot, ig_media_cache, competitors/competitor_posts).
// Exportação em PDF (jspdf) e CSV. Sem dados no período: "—" + aviso.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileText, FileSpreadsheet, Loader2, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Skeleton } from '../components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Label } from '../components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select'
import { Input } from '../components/ui/input'
import { loadReport, type ReportData } from '../services/report'
import { exportCsv, exportPdf, fmtDate, fmtNum } from '../lib/reportExport'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

type Preset = '7' | '30' | '90' | 'custom'

const presetLabel: Record<Preset, string> = {
  '7': 'Últimos 7 dias',
  '30': 'Últimos 30 dias',
  '90': 'Últimos 90 dias',
  custom: 'Período personalizado',
}

export default function Relatorios() {
  const [preset, setPreset] = useState<Preset>('30')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [data, setData] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const range = useMemo(() => {
    const end = new Date()
    end.setHours(23, 59, 59, 999)
    if (preset === 'custom') {
      if (!from || !to) return null
      const start = new Date(`${from}T00:00:00`)
      const stop = new Date(`${to}T23:59:59.999`)
      if (isNaN(start.getTime()) || isNaN(stop.getTime()) || start > stop) return null
      return { start, end: stop }
    }
    const days = Number(preset)
    const start = new Date(end)
    start.setDate(start.getDate() - (days - 1))
    start.setHours(0, 0, 0, 0)
    return { start, end }
  }, [preset, from, to])

  const build = useCallback(async () => {
    if (!range) return
    setLoading(true)
    setError(null)
    try {
      setData(await loadReport(range.start, range.end))
    } catch {
      setError('Não foi possível carregar os dados do relatório. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
    if (range) build()
    else setLoading(false)
  }, [range, build])

  const periodText = data ? `${fmtDate(data.period_start)} a ${fmtDate(data.period_end)}` : '—'

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            Relatório — Resumo executivo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="report-period">Período</Label>
              <Select value={preset} onValueChange={(v) => setPreset(v as Preset)}>
                <SelectTrigger id="report-period" className="w-[220px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(presetLabel) as Preset[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {presetLabel[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {preset === 'custom' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="report-from">De</Label>
                  <Input
                    id="report-from"
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="w-[170px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="report-to">Até</Label>
                  <Input
                    id="report-to"
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="w-[170px]"
                  />
                </div>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={build}
              disabled={loading || !range}
              aria-label="Atualizar relatório"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Atualizar
            </Button>
          </div>

          {preset === 'custom' && !range && (
            <p className="text-sm text-muted-foreground">
              Informe as datas de início e fim para gerar o relatório.
            </p>
          )}
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Erro</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading && !data ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : data ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
                Resumo do período: {periodText}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Conta monitorada:{' '}
                {data.account ? (
                  <span className="font-semibold" style={{ color: BRAND_NAVY }}>
                    @{data.account.username}
                    {data.account.name ? ` — ${data.account.name}` : ''}
                  </span>
                ) : (
                  '—'
                )}
                {' · '}Seguidores: {fmtNum(data.account?.followers ?? null)}
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {data.kpis.map((k) => (
                  <div
                    key={k.label}
                    className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <p className="text-xs text-[#64748B]">{k.label}</p>
                    <p className="mt-1 text-xl font-bold" style={{ color: BRAND_NAVY }}>
                      {k.value === null ? '—' : fmtNum(k.value)}
                    </p>
                    {k.value === null && (
                      <p className="text-[11px] text-[#64748B]">
                        sem dados no período{k.hint ? ` · ${k.hint}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
                Melhores publicações (por engajamento)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.top_posts.length === 0 ? (
                <p className="text-sm text-muted-foreground">— sem dados no período</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-left text-xs uppercase tracking-wide text-[#64748B]">
                        <th scope="col" className="py-2 pr-3 font-semibold">
                          Data
                        </th>
                        <th scope="col" className="py-2 pr-3 font-semibold">
                          Tipo
                        </th>
                        <th scope="col" className="py-2 pr-3 text-right font-semibold">
                          Curtidas
                        </th>
                        <th scope="col" className="py-2 pr-3 text-right font-semibold">
                          Comentários
                        </th>
                        <th scope="col" className="py-2 pr-3 text-right font-semibold">
                          Engajamento
                        </th>
                        <th scope="col" className="py-2 pr-3 font-semibold">
                          Legenda
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.top_posts.map((p) => (
                        <tr key={p.id} className="border-b border-[#E2E8F0] last:border-0">
                          <td className="py-2.5 pr-3 whitespace-nowrap">{fmtDate(p.timestamp)}</td>
                          <td className="py-2.5 pr-3">
                            {p.media_product_type === 'REELS'
                              ? 'Reels'
                              : p.media_type === 'CAROUSEL_ALBUM'
                                ? 'Carrossel'
                                : p.media_type === 'VIDEO'
                                  ? 'Vídeo'
                                  : 'Feed'}
                          </td>
                          <td className="py-2.5 pr-3 text-right">{fmtNum(p.likes)}</td>
                          <td className="py-2.5 pr-3 text-right">{fmtNum(p.comments)}</td>
                          <td className="py-2.5 pr-3 text-right font-semibold">
                            {fmtNum(p.engagement)}
                          </td>
                          <td className="py-2.5 pr-3 max-w-[280px]">
                            <span className="line-clamp-2">{p.caption || 'Sem legenda'}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
                Comparativo de concorrentes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Publicações de concorrentes lançadas no período:{' '}
                {fmtNum(data.competitor_posts_available)}
              </p>
              {data.competitor_rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">— sem dados no período</p>
              ) : (
                <div className="space-y-6">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-left text-xs uppercase tracking-wide text-[#64748B]">
                          <th scope="col" className="py-2 pr-3 font-semibold">
                            #
                          </th>
                          <th scope="col" className="py-2 pr-3 font-semibold">
                            Concorrente
                          </th>
                          <th scope="col" className="py-2 pr-3 text-right font-semibold">
                            Publicações
                          </th>
                          <th scope="col" className="py-2 pr-3 text-right font-semibold">
                            Engajamento médio
                          </th>
                          <th scope="col" className="py-2 pr-3 text-right font-semibold">
                            Gap vs. @autorola.brasil
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...data.competitor_rows]
                          .sort((a, b) => (b.avg_engagement ?? -1) - (a.avg_engagement ?? -1))
                          .map((r, i) => (
                            <tr key={r.handle} className="border-b border-[#E2E8F0] last:border-0">
                              <td className="py-2.5 pr-3">{i + 1}</td>
                              <td className="py-2.5 pr-3 font-medium" style={{ color: BRAND_NAVY }}>
                                @{r.handle}
                              </td>
                              <td className="py-2.5 pr-3 text-right">{fmtNum(r.posts)}</td>
                              <td className="py-2.5 pr-3 text-right">{fmtNum(r.avg_engagement)}</td>
                              <td className="py-2.5 pr-3 text-right">
                                {r.gap === null
                                  ? '—'
                                  : `${r.gap >= 0 ? '+' : ''}${fmtNum(+r.gap.toFixed(1))}`}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                  {data.competitor_ranking.length > 0 && (
                    <div className="overflow-x-auto">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        Ranking das publicações lançadas (por engajamento)
                      </p>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] text-left text-xs uppercase tracking-wide text-[#64748B]">
                            <th scope="col" className="py-2 pr-3 font-semibold">
                              #
                            </th>
                            <th scope="col" className="py-2 pr-3 font-semibold">
                              Concorrente
                            </th>
                            <th scope="col" className="py-2 pr-3 font-semibold">
                              Tipo
                            </th>
                            <th scope="col" className="py-2 pr-3 font-semibold">
                              Data
                            </th>
                            <th scope="col" className="py-2 pr-3 text-right font-semibold">
                              Curtidas
                            </th>
                            <th scope="col" className="py-2 pr-3 text-right font-semibold">
                              Comentários
                            </th>
                            <th scope="col" className="py-2 pr-3 text-right font-semibold">
                              Engajamento
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.competitor_ranking.map((p, i) => (
                            <tr
                              key={`${p.handle}-${p.published_at}-${i}`}
                              className="border-b border-[#E2E8F0] last:border-0"
                            >
                              <td className="py-2.5 pr-3">{i + 1}</td>
                              <td className="py-2.5 pr-3 font-medium" style={{ color: BRAND_NAVY }}>
                                @{p.handle}
                              </td>
                              <td className="py-2.5 pr-3">{p.post_type}</td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                {fmtDate(p.published_at)}
                              </td>
                              <td className="py-2.5 pr-3 text-right">{fmtNum(p.likes)}</td>
                              <td className="py-2.5 pr-3 text-right">{fmtNum(p.comments)}</td>
                              <td className="py-2.5 pr-3 text-right font-semibold">
                                {fmtNum(p.engagement)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => exportPdf(data)}
              className="text-white"
              style={{ backgroundColor: BRAND_ORANGE }}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Exportar PDF
            </Button>
            <Button onClick={() => exportCsv(data)} variant="outline">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Exportar planilha (CSV)
            </Button>
          </div>
          <p className="text-xs text-[#64748B]">
            Números extraídos diretamente do banco do painel — nenhum valor é estimado. Indicadores
            sem retorno da API do Instagram aparecem como "—" no relatório.
          </p>
          <span className="sr-only" role="status">
            {loading ? 'Carregando relatório' : 'Relatório pronto'}
          </span>
          <Loader2 className="sr-only" aria-hidden="true" />
        </>
      ) : null}
    </div>
  )
}
