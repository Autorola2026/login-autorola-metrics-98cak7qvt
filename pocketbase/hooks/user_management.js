///
// Gestão de acessos da equipe (aba Configurações, papel admin).
//   - Bloqueia login de usuários desativados (active = false).
//   - Criação/alteração de papel e status exige admin; usuário comum só edita a si.
//   - Regra do JSVM do PocketBase: cada callback roda num pool de VM separado,
//     então TODA a lógica (constantes e funções inclusas) fica inline no callback —
//     nada de declarações de nível superior referenciadas dentro deles.

// ---------- Login: bloqueia contas desativadas ----------

onRecordAuthRequest((e) => {
  const isAdmin = (record) => {
    const roles = record.get('role')
    return roles === 'admin' || (roles && roles.indexOf('admin') !== -1)
  }
  if (!e.record.getBool('active')) {
    throw new BadRequestError('Conta desativada. Fale com um administrador da equipe.')
  }
  e.next()
}, 'users')

// ---------- Criação: só admin (gestão de acessos) ----------

onRecordCreate((e) => {
  const isAdmin = (record) => {
    const roles = record.get('role')
    return roles === 'admin' || (roles && roles.indexOf('admin') !== -1)
  }
  if (e.collection.name !== 'users') return e.next()
  const auth = e.requestInfo().auth
  if (!auth || !isAdmin(auth)) {
    throw new ForbiddenError('Apenas administradores podem adicionar usuários.')
  }
  if (!e.record.get('role')) e.record.set('role', 'visualizador')
  if (e.record.get('active') === null || e.record.get('active') === undefined) {
    e.record.set('active', true)
  }
  e.next()
}, 'users')

// ---------- Atualização: admin tudo; usuário comum só a si, sem tocar role/active ----------

onRecordUpdate((e) => {
  const isAdmin = (record) => {
    const roles = record.get('role')
    return roles === 'admin' || (roles && roles.indexOf('admin') !== -1)
  }
  if (e.collection.name !== 'users') return e.next()
  const auth = e.requestInfo().auth
  if (auth && isAdmin(auth)) return e.next() // admin pode tudo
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

// ---------- Exclusão: só admin ----------

onRecordDelete((e) => {
  const isAdmin = (record) => {
    const roles = record.get('role')
    return roles === 'admin' || (roles && roles.indexOf('admin') !== -1)
  }
  if (e.collection.name !== 'users') return e.next()
  const auth = e.requestInfo().auth
  if (!auth || !isAdmin(auth)) {
    throw new ForbiddenError('Apenas administradores podem remover usuários.')
  }
  e.next()
}, 'users')
