// Migração 0004: collections do módulo "Competidores".
// A coleta dos posts é MANUAL no app (a API oficial do Instagram não permite
// ler contas de terceiros), então aqui só existem as collections de apoio:
//   - competitors: handles de concorrentes (máx. 5 é regra do app, não do banco)
//   - competitor_posts: até 3 últimos posts lançados manualmente por concorrente
// Dados são compartilhados da empresa: qualquer usuário autenticado lê e escreve.
// IMPORTANTE: `fields` vai como ARRAY (objeto faz o PocketBase descartar tudo
// em silêncio — erro já cometido na migration 0002).
migrate(
  (app) => {
    // ---------- competitors ----------
    let competitors
    try {
      competitors = app.findCollectionByNameOrId('competitors')
    } catch (_) {
      competitors = new Collection({
        type: 'base',
        name: 'competitors',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'handle', type: 'text', required: true, min: 2, max: 60 },
          { name: 'note', type: 'text', max: 200 },
          {
            name: 'created_by',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            cascadeDelete: false,
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_competitors_handle ON competitors (handle)'],
      })
      app.save(competitors)
    }

    // ---------- competitor_posts ----------
    let posts
    try {
      posts = app.findCollectionByNameOrId('competitor_posts')
    } catch (_) {
      posts = new Collection({
        type: 'base',
        name: 'competitor_posts',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          {
            name: 'competitor',
            type: 'relation',
            required: true,
            collectionId: app.findCollectionByNameOrId('competitors').id,
            cascadeDelete: true,
            maxSelect: 1,
          },
          { name: 'published_at', type: 'date', required: true },
          {
            name: 'post_type',
            type: 'select',
            required: true,
            values: ['reels', 'carrossel', 'foto', 'video'],
            maxSelect: 1,
          },
          { name: 'likes', type: 'number', required: false, onlyInt: true, min: 0 },
          { name: 'comments', type: 'number', required: false, onlyInt: true, min: 0 },
          { name: 'caption', type: 'text', max: 2200 },
          { name: 'url', type: 'url' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_competitor_posts_competitor ON competitor_posts (competitor)'],
      })
      app.save(posts)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('competitor_posts'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('competitors'))
    } catch (_) {}
  },
)
