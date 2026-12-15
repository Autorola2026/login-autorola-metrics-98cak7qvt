// Migração 0003 (corretiva, idempotente): a migration 0002 gravou os `fields`
// das collections de cache do Instagram como OBJETO em vez de ARRAY, e o
// PocketBase descartou o array silenciosamente — as 3 collections ficaram sem
// nenhum campo de negócio, o que quebrava o sync via $connectors.executeAsOwner.
// Aqui adicionamos os campos que o hook de sync e as rotas de leitura usam.
migrate(
  (app) => {
    // ---------- ig_account_snapshot ----------
    // A 0002 criou a collection com fields vazios; created/updated (autodate)
    // também não existem, então precisam entrar junto.
    const account = app.findCollectionByNameOrId('ig_account_snapshot')
    if (!account.fields.getByName('username')) {
      account.fields.add(new TextField({ name: 'username', required: true }))
    }
    if (!account.fields.getByName('name')) {
      account.fields.add(new TextField({ name: 'name' }))
    }
    if (!account.fields.getByName('biography')) {
      account.fields.add(new TextField({ name: 'biography' }))
    }
    if (!account.fields.getByName('website')) {
      account.fields.add(new URLField({ name: 'website' }))
    }
    if (!account.fields.getByName('profile_picture_url')) {
      account.fields.add(new TextField({ name: 'profile_picture_url' }))
    }
    if (!account.fields.getByName('followers_count')) {
      account.fields.add(new NumberField({ name: 'followers_count', onlyInt: true }))
    }
    if (!account.fields.getByName('follows_count')) {
      account.fields.add(new NumberField({ name: 'follows_count', onlyInt: true }))
    }
    if (!account.fields.getByName('media_count')) {
      account.fields.add(new NumberField({ name: 'media_count', onlyInt: true }))
    }
    if (!account.fields.getByName('account_type')) {
      account.fields.add(new TextField({ name: 'account_type' }))
    }
    if (!account.fields.getByName('ig_user_id')) {
      account.fields.add(new TextField({ name: 'ig_user_id' }))
    }
    if (!account.fields.getByName('payload')) {
      account.fields.add(new JSONField({ name: 'payload', maxSize: 2097152 }))
    }
    if (!account.fields.getByName('synced_at')) {
      account.fields.add(new DateField({ name: 'synced_at', required: true }))
    }
    if (!account.fields.getByName('created')) {
      account.fields.add(new AutodateField({ name: 'created', onCreate: true }))
    }
    if (!account.fields.getByName('updated')) {
      account.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
    }
    if (!account.fields.getByName('ig_username_key')) {
      account.addIndex('idx_ig_snapshot_username', true, 'username', '')
    }
    app.save(account)

    // ---------- ig_follower_daily ----------
    const daily = app.findCollectionByNameOrId('ig_follower_daily')
    if (!daily.fields.getByName('date')) {
      daily.fields.add(new DateField({ name: 'date', required: true }))
    }
    if (!daily.fields.getByName('follower_count')) {
      daily.fields.add(new NumberField({ name: 'follower_count', onlyInt: true }))
    }
    if (!daily.fields.getByName('reach')) {
      daily.fields.add(new NumberField({ name: 'reach', onlyInt: true }))
    }
    if (!daily.fields.getByName('created')) {
      daily.fields.add(new AutodateField({ name: 'created', onCreate: true }))
    }
    if (!daily.fields.getByName('updated')) {
      daily.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
    }
    if (!daily.fields.getByName('ig_daily_date_key')) {
      daily.addIndex('idx_ig_daily_date', true, 'date', '')
    }
    app.save(daily)

    // ---------- ig_media_cache ----------
    const media = app.findCollectionByNameOrId('ig_media_cache')
    if (!media.fields.getByName('ig_media_id')) {
      media.fields.add(new TextField({ name: 'ig_media_id', required: true }))
    }
    if (!media.fields.getByName('caption')) {
      media.fields.add(new TextField({ name: 'caption' }))
    }
    if (!media.fields.getByName('media_type')) {
      media.fields.add(new TextField({ name: 'media_type', required: true }))
    }
    if (!media.fields.getByName('media_product_type')) {
      media.fields.add(new TextField({ name: 'media_product_type' }))
    }
    if (!media.fields.getByName('media_url')) {
      media.fields.add(new URLField({ name: 'media_url' }))
    }
    if (!media.fields.getByName('thumbnail_url')) {
      media.fields.add(new URLField({ name: 'thumbnail_url' }))
    }
    if (!media.fields.getByName('permalink')) {
      media.fields.add(new URLField({ name: 'permalink' }))
    }
    if (!media.fields.getByName('timestamp')) {
      media.fields.add(new DateField({ name: 'timestamp', required: true }))
    }
    if (!media.fields.getByName('like_count')) {
      media.fields.add(new NumberField({ name: 'like_count', onlyInt: true }))
    }
    if (!media.fields.getByName('comments_count')) {
      media.fields.add(new NumberField({ name: 'comments_count', onlyInt: true }))
    }
    if (!media.fields.getByName('view_count')) {
      media.fields.add(new NumberField({ name: 'view_count', onlyInt: true }))
    }
    if (!media.fields.getByName('saved_count')) {
      media.fields.add(new NumberField({ name: 'saved_count', onlyInt: true }))
    }
    if (!media.fields.getByName('shares_count')) {
      media.fields.add(new NumberField({ name: 'shares_count', onlyInt: true }))
    }
    if (!media.fields.getByName('insights')) {
      media.fields.add(new JSONField({ name: 'insights', maxSize: 524288 }))
    }
    if (!media.fields.getByName('created')) {
      media.fields.add(new AutodateField({ name: 'created', onCreate: true }))
    }
    if (!media.fields.getByName('updated')) {
      media.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
    }
    if (!media.fields.getByName('ig_media_unique_key')) {
      media.addIndex('idx_ig_media_id', true, 'ig_media_id', '')
    }
    app.save(media)
  },
  (app) => {
    // down: remove apenas os campos de negócio adicionados (a 0002 os criou,
    // mas o PocketBase os descartou — nada a reverter de fato).
    for (const name of ['ig_account_snapshot', 'ig_follower_daily', 'ig_media_cache']) {
      try {
        const col = app.findCollectionByNameOrId(name)
        for (const f of col.fields) {
          if (
            ['id', 'created', 'updated'].indexOf(f.name) === -1 &&
            f.name.indexOf('system') !== 0
          ) {
            col.fields.removeByName(f.name)
          }
        }
        app.save(col)
      } catch (_) {}
    }
  },
)
