// Migração: collections de cache dos dados reais do Instagram (@autorola.brasil).
// Os hooks pb_hooks sincronizam via $connectors.executeAsOwner (owner toolkit).
migrate(
  (app) => {
    // Snapshot de conta (perfil + métricas agregadas do mês)
    let account
    try {
      account = app.findCollectionByNameOrId('ig_account_snapshot')
    } catch (_) {
      account = new Collection({
        type: 'base',
        name: 'ig_account_snapshot',
        listRule: 'id != ""',
        viewRule: 'id != ""',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: {
          id: { type: 'autoid' },
          username: { type: 'text', required: true },
          payload: { type: 'json', required: true },
          synced_at: { type: 'date', required: true },
        },
        indexes: [],
      })
      app.save(account)
    }

    // Série diária de seguidores (e alcance quando a API entregar)
    let daily
    try {
      daily = app.findCollectionByNameOrId('ig_follower_daily')
    } catch (_) {
      daily = new Collection({
        type: 'base',
        name: 'ig_follower_daily',
        listRule: 'id != ""',
        viewRule: 'id != ""',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: {
          id: { type: 'autoid' },
          date: { type: 'date', required: true },
          follower_count: { type: 'number', required: true },
          reach: { type: 'number' },
        },
        indexes: [],
      })
      app.save(daily)
    }

    // Cache de mídias (posts reais do feed/Reels/Carrossel)
    let media
    try {
      media = app.findCollectionByNameOrId('ig_media_cache')
    } catch (_) {
      media = new Collection({
        type: 'base',
        name: 'ig_media_cache',
        listRule: 'id != ""',
        viewRule: 'id != ""',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: {
          id: { type: 'autoid' },
          ig_media_id: { type: 'text', required: true },
          caption: { type: 'text' },
          media_type: { type: 'text', required: true },
          media_product_type: { type: 'text' },
          media_url: { type: 'url' },
          thumbnail_url: { type: 'url' },
          permalink: { type: 'url' },
          timestamp: { type: 'date', required: true },
          like_count: { type: 'number' },
          comments_count: { type: 'number' },
          insights: { type: 'json' },
        },
        indexes: [],
      })
      app.save(media)
    }
  },
  (app) => {
    for (const name of ['ig_account_snapshot', 'ig_follower_daily', 'ig_media_cache']) {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch (_) {}
    }
  },
)
