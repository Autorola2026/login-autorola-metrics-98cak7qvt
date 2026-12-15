// Exportação do resumo executivo: PDF (jspdf + jspdf-autotable) e CSV.
// Sem dados no período, os valores saem como "—" com a indicação
// "sem dados no período" — nunca um número inventado.
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { ReportData } from '../services/report'

const BRAND_NAVY: [number, number, number] = [10, 37, 64]
const BRAND_ORANGE: [number, number, number] = [255, 90, 0]
const SEM_DADOS = 'sem dados no período'

export const fmtNum = (v: number | null | undefined): string =>
  typeof v === 'number' && isFinite(v) ? v.toLocaleString('pt-BR') : '—'

export const fmtDate = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR')
}

export const fmtDateTime = (iso: string | null | undefined): string => {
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

const periodLabel = (data: ReportData) =>
  `${fmtDate(data.period_start)} a ${fmtDate(data.period_end)}`

function buildPdf(doc: jsPDF, data: ReportData) {
  const width = doc.internal.pageSize.getWidth()
  const margin = 14

  // Cabeçalho
  doc.setFillColor(...BRAND_NAVY)
  doc.rect(0, 0, width, 30, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('Autorola Metrics — Resumo Executivo', margin, 13)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Período: ${periodLabel(data)}`, margin, 21)
  doc.text(`Gerado em: ${fmtDateTime(new Date().toISOString())}`, width - margin, 21, {
    align: 'right',
  })

  let y = 40
  doc.setTextColor(...BRAND_NAVY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Conta monitorada', margin, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  y += 6
  doc.text(
    data.account
      ? `@${data.account.username}${data.account.name ? ` — ${data.account.name}` : ''} · Seguidores: ${fmtNum(data.account.followers)} · Publicações (total da conta): ${fmtNum(data.account.media_count)}`
      : SEM_DADOS,
    margin,
    y,
  )
  y += 10

  // KPIs
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('KPIs do período', margin, y)
  autoTable(doc, {
    startY: y + 3,
    head: [['Indicador', 'Valor']],
    body: data.kpis.map((k) => {
      const hasValue = k.value !== null
      return [
        k.label,
        hasValue ? fmtNum(k.value) : `${'—'} (${SEM_DADOS})${k.hint ? ` — ${k.hint}` : ''}`,
      ]
    }),
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: BRAND_NAVY, textColor: 255 },
    margin: { left: margin, right: margin },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10

  // Top posts
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Melhores publicações (por engajamento)', margin, y)
  autoTable(doc, {
    startY: y + 3,
    head: [['Data', 'Tipo', 'Curtidas', 'Comentários', 'Engajamento', 'Legenda']],
    body:
      data.top_posts.length > 0
        ? data.top_posts.map((p) => [
            fmtDate(p.timestamp),
            p.media_product_type === 'REELS'
              ? 'Reels'
              : p.media_type === 'CAROUSEL_ALBUM'
                ? 'Carrossel'
                : p.media_type === 'VIDEO'
                  ? 'Vídeo'
                  : 'Feed',
            fmtNum(p.likes),
            fmtNum(p.comments),
            fmtNum(p.engagement),
            (p.caption || 'Sem legenda').slice(0, 60),
          ])
        : [['—', '—', '—', '—', '—', SEM_DADOS]],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: BRAND_ORANGE, textColor: 255 },
    margin: { left: margin, right: margin },
    columnStyles: { 5: { cellWidth: 70 } },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10

  // Concorrentes — ranking
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Comparativo de concorrentes', margin, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  y += 6
  doc.text(
    `Publicações de concorrentes lançadas no período: ${fmtNum(data.competitor_posts_available)}`,
    margin,
    y,
  )
  autoTable(doc, {
    startY: y + 3,
    head: [['#', 'Concorrente', 'Publicações', 'Engajamento médio', 'Gap vs. @autorola.brasil']],
    body:
      data.competitor_rows.length > 0
        ? [...data.competitor_rows]
            .sort((a, b) => (b.avg_engagement ?? -1) - (a.avg_engagement ?? -1))
            .map((r, i) => [
              String(i + 1),
              `@${r.handle}`,
              fmtNum(r.posts),
              fmtNum(r.avg_engagement),
              r.gap === null ? '—' : `${r.gap >= 0 ? '+' : ''}${fmtNum(+r.gap.toFixed(1))}`,
            ])
        : [['—', '—', '—', '—', SEM_DADOS]],
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: BRAND_NAVY, textColor: 255 },
    margin: { left: margin, right: margin },
  })

  // Ranking de posts dos concorrentes (se houver)
  if (data.competitor_ranking.length > 0) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text('Publicações dos concorrentes (ranking por engajamento)', margin, y)
    autoTable(doc, {
      startY: y + 4,
      head: [['#', 'Concorrente', 'Tipo', 'Data', 'Curtidas', 'Comentários', 'Engajamento']],
      body: data.competitor_ranking.map((p, i) => [
        String(i + 1),
        `@${p.handle}`,
        p.post_type,
        fmtDate(p.published_at),
        fmtNum(p.likes),
        fmtNum(p.comments),
        fmtNum(p.engagement),
      ]),
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: BRAND_NAVY, textColor: 255 },
      margin: { left: margin, right: margin },
    })
  }

  // Rodapé
  const pageCount = doc.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(120, 120, 120)
    doc.text(
      'Dados reais do painel (ig_account_snapshot, ig_media_cache, competitors/competitor_posts).',
      margin,
      doc.internal.pageSize.getHeight() - 8,
    )
  }
}

export function exportPdf(data: ReportData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  buildPdf(doc, data)
  doc.save(
    `autorola-metrics-resumo-${fmtDate(data.period_start).replaceAll('/', '-')}_${fmtDate(data.period_end).replaceAll('/', '-')}.pdf`,
  )
}

function csvCell(v: string): string {
  return `"${v.replaceAll('"', '""')}"`
}

export function exportCsv(data: ReportData) {
  const lines: string[] = []
  const sep = ';'
  lines.push(['Autorola Metrics — Resumo Executivo'].map(csvCell).join(sep))
  lines.push(['Período', periodLabel(data)].map(csvCell).join(sep))
  lines.push(['Gerado em', fmtDateTime(new Date().toISOString())].map(csvCell).join(sep))
  lines.push('')
  lines.push(
    [
      'Conta',
      '@' + (data.account?.username ?? ''),
      'Seguidores',
      fmtNum(data.account?.followers ?? null),
    ]
      .map(csvCell)
      .join(sep),
  )
  lines.push('')
  lines.push(['KPIs do período'].map(csvCell).join(sep))
  lines.push(['Indicador', 'Valor'].map(csvCell).join(sep))
  for (const k of data.kpis) {
    const hasValue = k.value !== null
    lines.push(
      [k.label, hasValue ? fmtNum(k.value) : `— (${SEM_DADOS})${k.hint ? ` — ${k.hint}` : ''}`]
        .map(csvCell)
        .join(sep),
    )
  }
  lines.push('')
  lines.push(['Melhores publicações (por engajamento)'].map(csvCell).join(sep))
  lines.push(
    ['Data', 'Tipo', 'Curtidas', 'Comentários', 'Engajamento', 'Legenda'].map(csvCell).join(sep),
  )
  if (data.top_posts.length === 0) {
    lines.push(['—', '—', '—', '—', '—', SEM_DADOS].map(csvCell).join(sep))
  }
  for (const p of data.top_posts) {
    lines.push(
      [
        fmtDate(p.timestamp),
        p.media_product_type === 'REELS'
          ? 'Reels'
          : p.media_type === 'CAROUSEL_ALBUM'
            ? 'Carrossel'
            : p.media_type === 'VIDEO'
              ? 'Vídeo'
              : 'Feed',
        fmtNum(p.likes),
        fmtNum(p.comments),
        fmtNum(p.engagement),
        (p.caption || 'Sem legenda').slice(0, 80),
      ]
        .map(csvCell)
        .join(sep),
    )
  }
  lines.push('')
  lines.push(['Comparativo de concorrentes'].map(csvCell).join(sep))
  lines.push(
    ['Concorrente', 'Publicações no período', 'Engajamento médio', 'Gap vs. @autorola.brasil']
      .map(csvCell)
      .join(sep),
  )
  if (data.competitor_rows.length === 0) {
    lines.push(['—', '—', '—', SEM_DADOS].map(csvCell).join(sep))
  }
  for (const r of data.competitor_rows) {
    lines.push(
      [
        `@${r.handle}`,
        fmtNum(r.posts),
        fmtNum(r.avg_engagement),
        r.gap === null ? '—' : `${r.gap >= 0 ? '+' : ''}${fmtNum(+r.gap.toFixed(1))}`,
      ]
        .map(csvCell)
        .join(sep),
    )
  }
  lines.push('')
  if (data.competitor_ranking.length > 0) {
    lines.push(['Publicações dos concorrentes (ranking por engajamento)'].map(csvCell).join(sep))
    lines.push(
      ['#', 'Concorrente', 'Tipo', 'Data', 'Curtidas', 'Comentários', 'Engajamento']
        .map(csvCell)
        .join(sep),
    )
    data.competitor_ranking.forEach((p, i) => {
      lines.push(
        [
          String(i + 1),
          `@${p.handle}`,
          p.post_type,
          fmtDate(p.published_at),
          fmtNum(p.likes),
          fmtNum(p.comments),
          fmtNum(p.engagement),
        ]
          .map(csvCell)
          .join(sep),
      )
    })
    lines.push('')
  }
  lines.push(
    ['Dados reais do painel (ig_account_snapshot, ig_media_cache, competitors/competitor_posts).']
      .map(csvCell)
      .join(sep),
  )

  const blob = new Blob(['\ufeff' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `autorola-metrics-resumo-${fmtDate(data.period_start).replaceAll('/', '-')}_${fmtDate(data.period_end).replaceAll('/', '-')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
