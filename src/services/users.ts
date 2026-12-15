// Gestão de acessos da equipe (aba Configurações, papel admin).
// Usa a collection `users` do PocketBase com os campos `role` (migration 0005)
// e `active`. A senha temporária é gerada no cliente e exibida na tela para
// repasse — nenhum e-mail é enviado.
import pb from '../lib/pocketbase/client'

export type Role = 'admin' | 'editor' | 'visualizador'
/** Alias de compatibilidade. */
export type UserRole = Role

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  editor: 'Editor',
  visualizador: 'Visualizador',
}

export interface TeamUser {
  id: string
  email: string
  name: string
  role: Role
  active: boolean
  verified: boolean
  created: string
}

export const TEMP_PASSWORD_LENGTH = 12

/** Gera uma senha temporária legível (blocos de letras/dígitos sem ambiguidade). */
export function generateTempPassword(): string {
  const pick = (len: number) => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
    let out = ''
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)]
    return out
  }
  return `${pick(4)}-${pick(4)}-${pick(4)}`
}

const toTeamUser = (r: Record<string, unknown>): TeamUser => {
  const role = (r.role as Role | undefined) ?? 'visualizador'
  return {
    id: String(r.id),
    email: String(r.email ?? ''),
    name: String(r.name ?? ''),
    role,
    active: r.active === undefined ? true : Boolean(r.active),
    verified: Boolean(r.verified),
    created: String(r.created ?? ''),
  }
}

export async function listUsers(): Promise<TeamUser[]> {
  const records = await pb.collection('users').getFullList({ sort: 'created' })
  return records.map(toTeamUser)
}

export async function createUser(input: {
  email: string
  name: string
  role: Role
  tempPassword: string
}): Promise<TeamUser> {
  const record = await pb.collection('users').create({
    email: input.email.trim(),
    name: input.name.trim(),
    role: input.role,
    active: true,
    verified: false,
    password: input.tempPassword,
    passwordConfirm: input.tempPassword,
  })
  return toTeamUser(record)
}

/** Altera o papel (role) de um usuário. */
export async function changeRole(id: string, role: Role): Promise<void> {
  await pb.collection('users').update(id, { role })
}

/** Ativa/desativa o acesso de um usuário. */
export async function setActive(id: string, active: boolean): Promise<void> {
  await pb.collection('users').update(id, { active })
}

/** Remove definitivamente o usuário. */
export async function removeUser(id: string): Promise<void> {
  await pb.collection('users').delete(id)
}
