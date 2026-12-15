// Gestão de acessos da equipe — apenas papel "admin".
// Listar, convidar (senha temporária exibida na tela), alterar papel,
// desativar/reativar e remover usuário, sempre com confirmação (AlertDialog).
import { useCallback, useEffect, useState } from 'react'
import pb from '../../lib/pocketbase/client'
import { useAuth } from '../../contexts/AuthContext'
import {
  listUsers,
  createUser,
  changeRole,
  setActive,
  removeUser,
  TEMP_PASSWORD_LENGTH,
  generateTempPassword,
  type TeamUser,
  type Role,
  ROLE_LABELS,
} from '../../services/users'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Skeleton } from '../ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '../ui/alert'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { Badge } from '../ui/badge'
import { extractFieldErrors, getErrorMessage } from '../../lib/pocketbase/errors'
import { Copy, KeyRound, Loader2, ShieldCheck, Trash2, UserPlus, UserX } from 'lucide-react'

const BRAND_NAVY = '#0A2540'
const BRAND_ORANGE = '#FF5A00'

type PendingAction =
  | { kind: 'remove'; user: TeamUser }
  | { kind: 'deactivate'; user: TeamUser }
  | { kind: 'activate'; user: TeamUser }
  | null

export function TeamManagement() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<TeamUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // convite
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<Role>('visualizador')
  const [inviting, setInviting] = useState(false)
  const [invited, setInvited] = useState<{ email: string; password: string } | null>(null)

  // papel / confirmações
  const [roleTarget, setRoleTarget] = useState<TeamUser | null>(null)
  const [roleDraft, setRoleDraft] = useState<Role | null>(null)
  const [roleSaving, setRoleSaving] = useState(false)
  const [pending, setPending] = useState<PendingAction>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setError(null)
    try {
      setUsers(await listUsers())
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível carregar os usuários.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  const handleInvite = async () => {
    setFormError(null)
    const email = inviteEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Informe um e-mail válido.')
      return
    }
    if (users.some((u) => u.email.toLowerCase() === email)) {
      setFormError('Já existe um usuário com este e-mail.')
      return
    }
    setInviting(true)
    try {
      const tempPassword = generateTempPassword()
      await createUser({ email, name: inviteName.trim(), role: inviteRole, tempPassword })
      setInvited({ email, password: tempPassword })
      setInviteEmail('')
      setInviteName('')
      setInviteRole('visualizador')
      await reload()
    } catch (err) {
      const fieldErrors = extractFieldErrors(err)
      setFormError(fieldErrors.email ?? getErrorMessage(err, 'Não foi possível criar o usuário.'))
    } finally {
      setInviting(false)
    }
  }

  const handleRoleSave = async () => {
    if (!roleTarget || !roleDraft || roleDraft === roleTarget.role) {
      setRoleTarget(null)
      return
    }
    setRoleSaving(true)
    try {
      await changeRole(roleTarget.id, roleDraft)
      setRoleTarget(null)
      await reload()
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível alterar o papel.'))
    } finally {
      setRoleSaving(false)
    }
  }

  const confirmPending = async () => {
    if (!pending) return
    setBusyId(pending.user.id)
    try {
      if (pending.kind === 'remove') await removeUser(pending.user.id)
      else await setActive(pending.user.id, pending.kind === 'activate')
      setPending(null)
      await reload()
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível concluir a ação.'))
      setPending(null)
    } finally {
      setBusyId(null)
    }
  }

  const isSelf = (u: TeamUser) => currentUser && u.id === currentUser.id
  const roleBadge = (role: Role) =>
    role === 'admin' ? 'default' : role === 'editor' ? 'secondary' : 'outline'

  const pendingTitle =
    pending?.kind === 'remove'
      ? `Remover ${pending.user.email}?`
      : pending?.kind === 'deactivate'
        ? `Desativar ${pending.user.email}?`
        : `Reativar ${pending?.user.email ?? ''}?`

  const pendingBody =
    pending?.kind === 'remove'
      ? 'Esta ação é permanente: o usuário perde o acesso imediatamente e não poderá entrar no painel. Prefere desativar apenas para suspender o acesso?'
      : pending?.kind === 'deactivate'
        ? 'O usuário deixará de acessar o painel imediatamente, mas o cadastro será mantido e poderá ser reativado depois.'
        : 'O usuário voltará a acessar o painel com a senha existente.'

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
          <ShieldCheck className="h-4 w-4" style={{ color: BRAND_ORANGE }} aria-hidden="true" />
          Gestão de acessos da equipe
        </CardTitle>
        <Button
          size="sm"
          className="text-white"
          style={{ backgroundColor: BRAND_ORANGE }}
          onClick={() => {
            setFormError(null)
            setInviteOpen(true)
          }}
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Convidar usuário
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Equipe com acesso ao Autorola Metrics. Apenas administradores veem e alteram esta seção.
        </p>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Erro</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Usuários da equipe com acesso ao painel</caption>
              <thead>
                <tr className="border-b border-[#E2E8F0] text-left text-xs uppercase tracking-wide text-[#64748B]">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Usuário
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Papel
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-[#E2E8F0] last:border-0">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium" style={{ color: BRAND_NAVY }}>
                        {u.name || '—'}
                        {isSelf(u) && (
                          <span className="ml-2 text-xs text-muted-foreground">(você)</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={roleBadge(u.role)}>{ROLE_LABELS[u.role]}</Badge>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={u.active ? 'secondary' : 'destructive'}>
                        {u.active ? 'Ativo' : 'Desativado'}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setRoleTarget(u)
                            setRoleDraft(u.role)
                          }}
                          aria-label={`Alterar papel de ${u.email}`}
                        >
                          Alterar papel
                        </Button>
                        {!isSelf(u) && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyId === u.id}
                              onClick={() =>
                                setPending({ kind: u.active ? 'deactivate' : 'activate', user: u })
                              }
                              aria-label={u.active ? `Desativar ${u.email}` : `Reativar ${u.email}`}
                            >
                              <UserX className="h-4 w-4" aria-hidden="true" />
                              {u.active ? 'Desativar' : 'Reativar'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700"
                              disabled={busyId === u.id}
                              onClick={() => setPending({ kind: 'remove', user: u })}
                              aria-label={`Remover ${u.email}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              Remover
                            </Button>
                          </>
                        )}
                        {busyId === u.id && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Dialog: convidar usuário */}
        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogContent aria-describedby="invite-desc">
            <DialogHeader>
              <DialogTitle>Convidar usuário</DialogTitle>
              <DialogDescription id="invite-desc">
                Um cadastro será criado com senha temporária para você repassar ao convidado.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-name">Nome</Label>
                <Input
                  id="invite-name"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  autoComplete="off"
                  placeholder="Ex.: Maria Clara"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">E-mail</Label>
                <Input
                  id="invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  autoComplete="off"
                  inputMode="email"
                  placeholder="nome@empresa.com.br"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Papel</Label>
                <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as Role)}>
                  <SelectTrigger id="invite-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {formError && (
                <p className="text-sm text-red-600" role="alert">
                  {formError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setInviteOpen(false)} disabled={inviting}>
                Cancelar
              </Button>
              <Button
                className="text-white"
                style={{ backgroundColor: BRAND_ORANGE }}
                onClick={handleInvite}
                disabled={inviting}
              >
                {inviting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Criar acesso
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog: senha temporária gerada */}
        <Dialog
          open={!!invited}
          onOpenChange={(open) => {
            if (!open) setInvited(null)
          }}
        >
          <DialogContent aria-describedby="temp-pass-desc">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" style={{ color: BRAND_ORANGE }} aria-hidden="true" />
                Acesso criado
              </DialogTitle>
              <DialogDescription id="temp-pass-desc">
                Repasse essas credenciais ao convidado. Elas não serão exibidas novamente.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <p className="text-sm text-muted-foreground">E-mail</p>
                <p className="font-medium" style={{ color: BRAND_NAVY }}>
                  {invited?.email}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Senha temporária</p>
                <div className="mt-1 flex items-center gap-2">
                  <code
                    className="rounded-md px-3 py-1.5 text-sm font-bold tracking-wide"
                    style={{ backgroundColor: '#F1F5F9', color: BRAND_NAVY }}
                  >
                    {invited?.password}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (invited) navigator.clipboard?.writeText(invited.password)
                    }}
                    aria-label="Copiar senha temporária"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copiar
                  </Button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Convide o usuário a trocar a senha no primeiro acesso, em Configurações.
              </p>
            </div>
            <DialogFooter>
              <Button
                className="text-white"
                style={{ backgroundColor: BRAND_ORANGE }}
                onClick={() => setInvited(null)}
              >
                Concluído
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog: alterar papel */}
        <Dialog
          open={!!roleTarget}
          onOpenChange={(open) => {
            if (!open) setRoleTarget(null)
          }}
        >
          <DialogContent aria-describedby="role-desc">
            <DialogHeader>
              <DialogTitle>Alterar papel</DialogTitle>
              <DialogDescription id="role-desc">{roleTarget?.email}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="role-select">Novo papel</Label>
              <Select value={roleDraft ?? undefined} onValueChange={(v) => setRoleDraft(v as Role)}>
                <SelectTrigger id="role-select">
                  <SelectValue placeholder="Selecione o papel" />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {roleTarget && roleDraft === 'admin' && roleTarget.role !== 'admin' && (
                <p className="text-xs text-muted-foreground">
                  Atenção: administradores podem gerenciar usuários e todos os dados do painel.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRoleTarget(null)} disabled={roleSaving}>
                Cancelar
              </Button>
              <Button
                className="text-white"
                style={{ backgroundColor: BRAND_ORANGE }}
                onClick={handleRoleSave}
                disabled={roleSaving || !roleDraft}
              >
                {roleSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Salvar papel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* AlertDialog: confirmação de desativar/reativar/remover */}
        <AlertDialog
          open={!!pending}
          onOpenChange={(open) => {
            if (!open) setPending(null)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{pendingTitle}</AlertDialogTitle>
              <AlertDialogDescription>{pendingBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busyId !== null}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault()
                  confirmPending()
                }}
                className={
                  pending?.kind === 'remove' ? 'bg-red-600 text-white hover:bg-red-700' : ''
                }
              >
                {busyId !== null && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {pending?.kind === 'remove'
                  ? 'Remover definitivamente'
                  : pending?.kind === 'deactivate'
                    ? 'Desativar'
                    : 'Reativar'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}
