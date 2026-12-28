// ABA "Post rápido": publicação REAL via hook do servidor
// (POST /backend/v1/posts/publish → contêiner + publish no @autorola.brasil).
import { useEffect, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Send, ImageIcon, Loader2, CheckCircle2, AlertTriangle, Instagram } from 'lucide-react'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

interface QuickPostResult {
  ok: boolean
  message: string
}

interface Props {
  /** Legenda/hashtags pré-preenchidas (proposta aprovada do Agente de Marketing). */
  prefill?: { caption: string; hashtags: string } | null
}

export function QuickPostTab({ prefill }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [caption, setCaption] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [result, setResult] = useState<QuickPostResult | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (prefill) {
      setCaption(prefill.caption)
      setHashtags(prefill.hashtags)
      setResult(null)
    }
  }, [prefill])

  const fullCaption = [caption.trim(), hashtags.trim()].filter(Boolean).join('\n\n')
  const canSubmit = !!file && caption.trim().length > 0 && !publishing

  const pickFile = (f: File | null | undefined) => {
    if (!f) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      setResult({ ok: false, message: 'Formato inválido. Use JPG, PNG ou WEBP.' })
      return
    }
    if (f.size > 10 * 1024 * 1024) {
      setResult({ ok: false, message: 'Imagem muito grande (máximo 10 MB).' })
      return
    }
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
    setResult(null)
  }

  const resetForm = () => {
    setFile(null)
    setPreviewUrl('')
    setCaption('')
    setHashtags('')
    setResult(null)
  }

  const publish = async () => {
    if (!file) return
    setConfirmOpen(false)
    setPublishing(true)
    setResult(null)
    try {
      // Converte a imagem para data URL — o hook do servidor espera base64.
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
        reader.readAsDataURL(file)
      })
      await pb.send('/backend/v1/posts/publish', {
        method: 'POST',
        body: { image: dataUrl, caption: caption.trim(), hashtags: hashtags.trim() },
      })
      setResult({ ok: true, message: 'Post publicado no Instagram! Confira em @autorola.brasil.' })
      resetForm()
    } catch (err) {
      const detail =
        err && typeof err === 'object' && 'response' in err
          ? ((err as { response?: { detail?: string; message?: string } }).response?.detail ??
            (err as { response?: { message?: string } }).response?.message)
          : err instanceof Error
            ? err.message
            : undefined
      setResult({
        ok: false,
        message: detail || 'Falha ao publicar no Instagram. Tente novamente.',
      })
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
            <Instagram className="h-4 w-4" aria-hidden="true" />
            Novo post — @autorola.brasil
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Publicação real via API oficial do Instagram. O post sai na conta assim que você
            confirmar.
          </p>

          {result && (
            <Alert variant={result.ok ? 'default' : 'destructive'}>
              {result.ok ? (
                <CheckCircle2
                  className="h-4 w-4"
                  style={{ color: BRAND_ORANGE }}
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              )}
              <AlertTitle>{result.ok ? 'Sucesso' : 'Erro'}</AlertTitle>
              <AlertDescription>{result.message}</AlertDescription>
            </Alert>
          )}

          {/* Upload de imagem */}
          <div className="space-y-1.5">
            <Label htmlFor="quickpost-image">Imagem (obrigatória)</Label>
            <div
              role="button"
              tabIndex={0}
              aria-label="Enviar imagem do post"
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                pickFile(e.dataTransfer.files?.[0])
              }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[12px] border-2 border-dashed p-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                dragOver ? 'border-[#FF5A00] bg-[#FF5A00]/5' : 'border-[#E2E8F0] hover:bg-[#F5F7FA]'
              }`}
            >
              <ImageIcon className="h-6 w-6 text-[#64748B]" aria-hidden="true" />
              <span className="text-sm text-[#0A2540]">
                Clique para escolher ou arraste uma imagem
              </span>
              <span className="text-xs text-muted-foreground">JPG, PNG ou WEBP · até 10 MB</span>
              {file && (
                <Badge style={{ backgroundColor: BRAND_NAVY, color: '#fff' }} className="mt-1">
                  {file.name}
                </Badge>
              )}
            </div>
            <input
              ref={inputRef}
              id="quickpost-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </div>

          {/* Legenda e hashtags */}
          <div className="space-y-1.5">
            <Label htmlFor="quickpost-caption">Descrição / legenda (obrigatória)</Label>
            <Textarea
              id="quickpost-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ex.: Novos elétricos chegando no leilão de quinta!"
              rows={4}
              maxLength={2200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quickpost-hashtags">Hashtags (opcional — separadas por espaço)</Label>
            <Input
              id="quickpost-hashtags"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder="#autorolabrasil #leilao #eletricos"
              autoComplete="off"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{fullCaption.length}/2200 caracteres</p>
            <Button
              onClick={() => setConfirmOpen(true)}
              disabled={!canSubmit}
              className="text-white"
              style={{ backgroundColor: BRAND_ORANGE }}
            >
              {publishing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Publicando…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Publicar
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Preview estilo Instagram */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base" style={{ color: BRAND_NAVY }}>
            Pré-visualização
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mx-auto w-full max-w-sm overflow-hidden rounded-[16px] border bg-white">
            <div className="flex items-center gap-2 p-3">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: BRAND_NAVY }}
              >
                <Instagram className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-sm font-semibold" style={{ color: BRAND_NAVY }}>
                autorola.brasil
              </span>
            </div>
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Pré-visualização da imagem do post"
                width={400}
                height={400}
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div
                className="flex aspect-square w-full items-center justify-center text-sm text-white/70"
                style={{ backgroundColor: BRAND_NAVY }}
              >
                A imagem aparece aqui
              </div>
            )}
            <p
              className="whitespace-pre-wrap break-words p-3 text-sm"
              style={{ color: BRAND_NAVY }}
            >
              <span className="font-semibold">autorola.brasil </span>
              {fullCaption || (
                <span className="text-muted-foreground">Sua legenda aparece aqui</span>
              )}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Confirmação explícita */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle style={{ color: BRAND_NAVY }}>Publicar no Instagram?</DialogTitle>
            <DialogDescription>
              Este post será publicado de verdade na conta @autorola.brasil via API oficial. Não dá
              para desfazer depois de publicado.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={publish}
              className="text-white"
              style={{ backgroundColor: BRAND_ORANGE }}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Publicar agora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
