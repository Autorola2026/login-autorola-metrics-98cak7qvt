// ABA "Calendário de posts": visão semana/mês alternável dos posts programados,
// agendamento com data/hora, cancelamento com confirmação e badges manual vs IA.
import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Loader2,
  Trash2,
  Bot,
  User,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  deleteScheduledPost,
  schedulePost,
  localToUtcIso,
  formatScheduleLabel,
  fileUrl,
  type ScheduledPost,
} from '@/services/scheduledPosts'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function startOfWeek(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - x.getDay())
  return x
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

interface Props {
  posts: ScheduledPost[]
  onChanged: () => void
  /** Pré-preenche o formulário (vindo da aprovação de proposta do agente). */
  prefill?: { caption: string; hashtags: string } | null
  createdBy: string
}

export function CalendarTab({ posts, onChanged, prefill, createdBy }: Props) {
  const [view, setView] = useState<'week' | 'month'>('month')
  const [anchor, setAnchor] = useState(() => new Date())
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleDate, setScheduleDate] = useState('')
  const [selectedDay, setSelectedDay] = useState<Date | null>(null)
  const [cancelTarget, setCancelTarget] = useState<ScheduledPost | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [caption, setCaption] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [time, setTime] = useState('12:00')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [imageInputKey, setImageInputKey] = useState(0)

  // Pré-preenchimento vindo da aba do Agente (proposta aprovada para agendar):
  // abre o diálogo com a legenda/hashtags já na legenda — o usuário anexa a
  // imagem e confirma a data/hora. O post só nasce com origem "manual" quando
  // o humano salva; o agente marca "ai" via aprovação.
  useEffect(() => {
    if (prefill) {
      setCaption(prefill.caption)
      setHashtags(prefill.hashtags)
      setScheduleOpen(true)
    }
  }, [prefill])

  const days = useMemo(() => {
    if (view === 'week') {
      const start = startOfWeek(anchor)
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start)
        d.setDate(start.getDate() + i)
        return d
      })
    }
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const gridStart = startOfWeek(first)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart)
      d.setDate(gridStart.getDate() + i)
      return d
    })
  }, [view, anchor])

  const postsByDay = useMemo(() => {
    const map = new Map<string, ScheduledPost[]>()
    for (const p of posts) {
      const d = new Date(p.scheduled_at)
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
      const arr = map.get(key) ?? []
      arr.push(p)
      map.set(key, arr)
    }
    return map
  }, [posts])

  const openScheduleFor = (day: Date) => {
    setSelectedDay(day)
    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
      day.getDate(),
    ).padStart(2, '0')}`
    setScheduleDate(iso)
    setScheduleOpen(true)
  }

  const saveSchedule = async () => {
    setError('')
    if (!image) {
      setError('Envie uma imagem para agendar o post.')
      return
    }
    if (!caption.trim()) {
      setError('Escreva a legenda do post.')
      return
    }
    if (!scheduleDate || !time) {
      setError('Escolha a data e o horário da publicação.')
      return
    }
    setSaving(true)
    try {
      const isoLocal = `${scheduleDate}T${time}`
      await schedulePost({
        image,
        caption: caption.trim(),
        hashtags: hashtags.trim(),
        // O PocketBase grava a data como UTC — converte o horário local.
        scheduledAtLocal: localToUtcIso(isoLocal),
        origin: 'manual',
        createdBy,
      })
      setScheduleOpen(false)
      setCaption('')
      setHashtags('')
      setImage(null)
      setImageUrl('')
      setImageInputKey((k) => k + 1)
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível agendar o post.')
    } finally {
      setSaving(false)
    }
  }

  const confirmCancel = async () => {
    if (!cancelTarget) return
    setDeleting(true)
    try {
      await deleteScheduledPost(cancelTarget.id)
      setCancelTarget(null)
      onChanged()
    } catch {
      setError('Não foi possível cancelar a programação.')
    } finally {
      setDeleting(false)
    }
  }

  const statusIcon = (p: ScheduledPost) => {
    if (p.status === 'published') return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
    if (p.status === 'failed') return <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
    return <Clock className="h-3.5 w-3.5" aria-hidden="true" />
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Calendário de posts
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="flex rounded-[10px] border border-[#E2E8F0] p-0.5">
              <button
                type="button"
                onClick={() => setView('week')}
                aria-pressed={view === 'week'}
                className={cn(
                  'rounded-[8px] px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#FF5A00]',
                  view === 'week' ? 'text-white' : 'text-[#0A2540] hover:bg-[#F5F7FA]',
                )}
                style={view === 'week' ? { backgroundColor: BRAND_NAVY } : undefined}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => setView('month')}
                aria-pressed={view === 'month'}
                className={cn(
                  'rounded-[8px] px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#FF5A00]',
                  view === 'month' ? 'text-white' : 'text-[#0A2540] hover:bg-[#F5F7FA]',
                )}
                style={view === 'month' ? { backgroundColor: BRAND_NAVY } : undefined}
              >
                Mês
              </button>
            </div>
            <Button
              size="sm"
              className="text-white"
              style={{ backgroundColor: BRAND_ORANGE }}
              onClick={() => openScheduleFor(new Date())}
            >
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              Agendar post
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Navegação do período */}
          <div className="mb-3 flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Período anterior"
              onClick={() => {
                const d = new Date(anchor)
                if (view === 'week') d.setDate(d.getDate() - 7)
                else d.setMonth(d.getMonth() - 1)
                setAnchor(d)
              }}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <p className="text-sm font-semibold" style={{ color: BRAND_NAVY }}>
              {view === 'week'
                ? `${startOfWeek(anchor).toLocaleDateString('pt-BR')} — ${(() => {
                    const e = startOfWeek(anchor)
                    e.setDate(e.getDate() + 6)
                    return e.toLocaleDateString('pt-BR')
                  })()}`
                : anchor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
            </p>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Próximo período"
              onClick={() => {
                const d = new Date(anchor)
                if (view === 'week') d.setDate(d.getDate() + 7)
                else d.setMonth(d.getMonth() + 1)
                setAnchor(d)
              }}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {/* Grade */}
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((w) => (
              <div key={w} className="pb-1 text-center text-xs font-semibold text-muted-foreground">
                {w}
              </div>
            ))}
            {days.map((day, i) => {
              const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
              const dayPosts = postsByDay.get(key) ?? []
              const inMonth = view === 'week' || day.getMonth() === anchor.getMonth()
              const today = sameDay(day, new Date())
              return (
                <div
                  key={i}
                  className={cn(
                    'min-h-16 rounded-[8px] border p-1 text-left sm:min-h-20',
                    inMonth ? 'bg-white' : 'bg-[#F5F7FA]/60',
                    today ? 'border-[#FF5A00]' : 'border-[#E2E8F0]',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'text-xs font-medium',
                        inMonth ? 'text-[#0A2540]' : 'text-[#94A3B8]',
                        today && 'font-bold text-[#FF5A00]',
                      )}
                    >
                      {day.getDate()}
                    </span>
                    <button
                      type="button"
                      aria-label={`Agendar post em ${day.toLocaleDateString('pt-BR')}`}
                      className="rounded-full p-0.5 text-[#64748B] opacity-0 transition-opacity hover:bg-[#F5F7FA] focus-visible:opacity-100 group-hover:opacity-100 hover:opacity-100"
                      onClick={() => openScheduleFor(day)}
                    >
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-0.5 space-y-0.5">
                    {dayPosts.slice(0, view === 'week' ? 6 : 3).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedDay(sameDay(day, new Date()) ? day : day)}
                        className="w-full truncate rounded-[6px] px-1 py-0.5 text-left text-[10px] font-medium text-white"
                        style={{ backgroundColor: p.origin === 'ai' ? BRAND_ORANGE : BRAND_NAVY }}
                        title={p.caption}
                      >
                        {p.origin === 'ai' ? 'IA' : 'Manual'} ·{' '}
                        {new Date(p.scheduled_at).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </button>
                    ))}
                    {dayPosts.length > (view === 'week' ? 6 : 3) && (
                      <p className="text-[10px] text-muted-foreground">
                        +{dayPosts.length - (view === 'week' ? 6 : 3)} mais
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: BRAND_NAVY }}
              />
              Manual
            </span>
            <span className="flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: BRAND_ORANGE }}
              />
              Agente IA
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Lista dos posts programados */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Posts programados
          </CardTitle>
        </CardHeader>
        <CardContent>
          {posts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum post programado ainda. Use "Agendar post" para criar o primeiro.
            </p>
          ) : (
            <ul className="space-y-2">
              {posts.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-3 rounded-[12px] border border-[#E2E8F0] p-3"
                >
                  <img
                    src={fileUrl(p, '256x256')}
                    alt={`Imagem do post agendado — ${p.caption.slice(0, 40)}`}
                    width={48}
                    height={48}
                    className="h-12 w-12 rounded-[8px] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" style={{ color: BRAND_NAVY }}>
                      {p.caption}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatScheduleLabel(p.scheduled_at)}
                    </p>
                    {p.error_message && <p className="text-xs text-red-600">{p.error_message}</p>}
                  </div>
                  <Badge
                    variant="outline"
                    className="gap-1"
                    style={
                      p.origin === 'ai'
                        ? { borderColor: BRAND_ORANGE, color: BRAND_ORANGE }
                        : { borderColor: BRAND_NAVY, color: BRAND_NAVY }
                    }
                  >
                    {p.origin === 'ai' ? (
                      <Bot className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <User className="h-3 w-3" aria-hidden="true" />
                    )}
                    {p.origin === 'ai' ? 'IA' : 'Manual'}
                  </Badge>
                  <Badge variant="outline" className="gap-1">
                    {statusIcon(p)}
                    {p.status === 'pending'
                      ? 'Programado'
                      : p.status === 'published'
                        ? 'Publicado'
                        : 'Falhou'}
                  </Badge>
                  {p.status === 'pending' && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Cancelar programação"
                      onClick={() => setCancelTarget(p)}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Dialog de agendamento */}
      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle style={{ color: BRAND_NAVY }}>Agendar post</DialogTitle>
            <DialogDescription>
              O post é publicado automaticamente na data e hora escolhidas (horário do seu
              dispositivo).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="sched-image">Imagem (obrigatória)</Label>
              <Input
                key={imageInputKey}
                id="sched-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  setImage(f)
                  setImageUrl(f ? URL.createObjectURL(f) : '')
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sched-caption">Legenda (obrigatória)</Label>
              <Textarea
                id="sched-caption"
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={2200}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sched-hashtags">Hashtags (opcional)</Label>
              <Input
                id="sched-hashtags"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                placeholder="#autorolabrasil #leilao"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-date">Data</Label>
                <Input
                  id="sched-date"
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-time">Horário</Label>
                <Input
                  id="sched-time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>
            {imageUrl && (
              <img
                src={imageUrl}
                alt="Pré-visualização do post agendado"
                width={200}
                height={200}
                className="h-24 w-24 rounded-[8px] object-cover"
              />
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={saveSchedule}
              disabled={saving}
              className="text-white"
              style={{ backgroundColor: BRAND_ORANGE }}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Agendando…
                </>
              ) : (
                'Agendar'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de cancelamento */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar esta programação?</AlertDialogTitle>
            <AlertDialogDescription>
              O post de {cancelTarget ? formatScheduleLabel(cancelTarget.scheduled_at) : ''} deixará
              de ser publicado automaticamente. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Manter</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                confirmCancel()
              }}
              disabled={deleting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                'Cancelar programação'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
