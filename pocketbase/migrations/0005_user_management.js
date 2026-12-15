// Migração 0005: gestão de acessos da equipe.
//   - users.role: select (admin | editor | visualizador), array de 1 (padrão da 0004)
//   - users.active: bool (desativar/reativar acesso)
// Usuário existente (mcb@autorola.com.br) vira admin. Idempotente.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!users.fields.getByName('role')) {
      users.fields.add(
        new SelectField({
          name: 'role',
          values: ['admin', 'editor', 'visualizador'],
          maxSelect: 1,
        }),
      )
    }
    if (!users.fields.getByName('active')) {
      users.fields.add(new BoolField({ name: 'active' }))
    }

    // Regras de acesso: admin vê e gerencia todos; usuário comum só se vê.
    // Criação exige admin (gestão de acessos na tela Configurações).
    const ADMIN_ONLY = "@request.auth.role ?= 'admin'"
    users.listRule = ADMIN_ONLY
    users.viewRule = "id = @request.auth.id || @request.auth.role ?= 'admin'"
    users.createRule = ADMIN_ONLY
    users.updateRule = "id = @request.auth.id || @request.auth.role ?= 'admin'"
    users.deleteRule = ADMIN_ONLY
    app.save(users)

    // Migra o admin existente: mcb@autorola.com.br = admin e ativo
    try {
      const admin = app.findAuthRecordByEmail('_pb_users_auth_', 'mcb@autorola.com.br')
      admin.set('role', 'admin')
      admin.set('active', true)
      app.save(admin)
    } catch (_) {
      // usuário não existe (ex.: base zerada) — nada a migrar
    }
  },
  (app) => {
    try {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      users.fields.removeByName('role')
      users.fields.removeByName('active')
      app.save(users)
    } catch (_) {}
  },
)
