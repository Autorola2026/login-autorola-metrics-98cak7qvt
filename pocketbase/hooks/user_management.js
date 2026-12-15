///
// Gestão de acessos da equipe (aba Configurações, papel admin).
//   - Bloqueia login de usuários desativados (active = false).
//   - Regras da collection users: só admin lista/gerencia; usuário comum só se vê.
//   - Criação passa a exigir admin (sem auto-cadastro aberto).

const ROLE_ADMIN = 'admin'

const isAdminFilter = (record) => {
  const roles = record.get('role')
  return roles === ROLE_ADMIN || (roles && roles.indexOf(ROLE_ADMIN) !== -1)
}

onRecordAuthRequest((e) => {
  if (!e.record.getBool('active')) {
    throw new BadRequestError('Conta desativada. Fale com um administrador da equipe.')
  }
  e.next()
}, 'users')

onRecordCreate((e) => {
  if (e.collection.name !== 'users') return e.next()
  // A criação de usuários passa pela gestão de acessos (tela de admin).
  // A flagged-exception: o próprio admin logado criando via gestão de acessos.
  const auth = e.requestInfo().auth
  if (!auth || !isAdminFilter(auth)) {
    throw new ForbiddenError('Apenas administradores podem adicionar usuários.')
  }
  if (!e.record.get('role')) e.record.set('role', 'visualizador')
  if (e.record.get('active') === null || e.record.get('active') === undefined) {
    e.record.set('active', true)
  }
  e.next()
}, 'users')

onRecordUpdate((e) => {
  if (e.collection.name !== 'users') return e.next()
  const auth = e.requestInfo().auth
  if (auth && isAdminFilter(auth)) return e.next() // admin pode tudo
  // Usuário comum só pode editar a si mesmo (perfil) e não pode tocar em role/active.
  if (!auth || auth.id !== e.record.id) {
    throw new ForbiddenError('Você não tem permissão para editar este usuário.')
  }
  const orig = e.record.original()
  if (orig.get('role') !== e.record.get('role') || orig.get('active') !== e.record.get('active')) {
    throw new ForbiddenError('Apenas administradores podem alterar papel ou status de acesso.')
  }
  e.next()
}, 'users')

onRecordDelete((e) => {
  if (e.collection.name !== 'users') return e.next()
  const auth = e.requestInfo().auth
  if (!auth || !isAdminFilter(auth)) {
    throw new ForbiddenError('Apenas administradores podem remover usuários.')
  }
  e.next()
}, 'users')
