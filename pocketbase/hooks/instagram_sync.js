///
// Sincronização e consulta dos dados REAIS do Instagram @autorola.brasil.
// Usa o conector do dono do app (owner toolkit "instagram") — nunca OAuth manual
// nem chamadas diretas à API do Instagram no frontend.
//
// IMPORTANTE (limitação do JSVM do PocketBase): cada callback roda num pool de VM
// separado, então TODA a lógica (constantes inclusas) fica inline no callback.

// ---------- Cron: re-sincroniza o cache a cada 3 horas ----------

cronAdd('ig_sync_3h', '*/2 * * * *', () => {
  const IG_USER_ID = '29542475718671207'
  const IG_USERNAME = 'autorola.brasil'
  const MEDIA_FIELDS =
    'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,username'
  const MAX_MEDIA = 12
  const MAX_MEDIA_PAGE = 100
  const execTool = (tool, args) => {
    const res = $connectors.executeAsOwner(tool, args)
    if (!res || res.successful !== true) {
      throw new Error(
        'Conector Instagram indisponível: ' + ((res && res.error) || 'resposta inválida'),
      )
    }
    return res.data
  }
  const toNumber = (value) => {
    const n = typeof value === 'string' ? parseFloat(value) : value
    return typeof n === 'number' && isFinite(n) ? n : null
  }
  const toDate = (value) => {
    if (typeof value !== 'string' || !value) return null
    const d = new Date(value)
    return isNaN(d.getTime()) ? null : d.toISOString().replace('T', ' ')
  }
  const upsertSnapshot = (data) => {
    const nowStr = new Date().toISOString().replace('T', ' ')
    let accountRec
    try {
      accountRec = $app.findFirstRecordByFilter('ig_account_snapshot', 'username = {:u}', {
        u: IG_USERNAME,
      })
    } catch (_) {
      accountRec = new Record($app.findCollectionByNameOrId('ig_account_snapshot'))
      accountRec.set('username', IG_USERNAME)
    }
    accountRec.set('payload', JSON.stringify(data))
    const setTyped = (rec, d) => {
      if (!d || typeof d !== 'object') return
      rec.set('username', d.username || IG_USERNAME)
      rec.set('ig_user_id', String(d.id || IG_USER_ID))
      rec.set('name', d.name || '')
      rec.set('biography', d.biography || '')
      rec.set('website', d.website || '')
      rec.set('profile_picture_url', d.profile_picture_url || '')
      rec.set('account_type', d.account_type || '')
      const followers = toNumber(d.followers_count)
      const media = toNumber(d.media_count)
      const follows = toNumber(d.follows_count)
      if (followers !== null) rec.set('followers_count', followers)
      if (media !== null) rec.set('media_count', media)
      if (follows !== null) rec.set('follows_count', follows)
    }
    setTyped(accountRec, data)
    accountRec.set('synced_at', nowStr)
    $app.save(accountRec)
  }

  try {
    // 1. Perfil
    const profileData = execTool('INSTAGRAM_GET_USER_INFO', {
      ig_user_id: IG_USER_ID,
      fields:
        'id,user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count,biography,website',
    })
    if (!profileData || typeof profileData !== 'object')
      throw new Error('Resposta inesperada de perfil')
    upsertSnapshot(profileData)

    // 2. Série diária de seguidores (a API normalmente entrega só os últimos dias)
    let daysInserted = 0
    try {
      const series = execTool('INSTAGRAM_GET_USER_INSIGHTS', {
        ig_user_id: IG_USER_ID,
        metric: ['follower_count', 'reach'],
        metric_type: 'time_series',
        period: 'day',
      })
      // A resposta vem embrulhada: { data: [ { name, values: [...] } ] }
      const first = series && (series[0] || (series.data && series.data[0]))
      const rows = (first && first.values) || []
      for (const row of rows) {
        const value = toNumber(row.value)
        // value 0 = métrica indisponível para a conta (Instagram exige 30+ dias);
        // gravar 0 inventaria um dado que a API não entrega.
        if (!row.date || value === null || value <= 0) continue
        const dayDate = toDate(row.date + 'T00:00:00Z')
        if (!dayDate) continue
        try {
          $app.findFirstRecordByFilter('ig_follower_daily', 'date = {:d}', { d: dayDate })
          continue // já existe
        } catch (_) {
          const rec = new Record($app.findCollectionByNameOrId('ig_follower_daily'))
          rec.set('date', dayDate)
          rec.set('follower_count', value)
          $app.save(rec)
          daysInserted++
        }
      }
    } catch (e) {
      console.warn('ig_sync_3h: série de follower_count falhou', e && e.message)
    }

    // 3. Totais do mês (views, profile_views). Métrica ausente NÃO é inventada.
    const monthly = {}
    try {
      const totals = execTool('INSTAGRAM_GET_USER_INSIGHTS', {
        ig_user_id: IG_USER_ID,
        metric: ['views', 'profile_views'],
        metric_type: 'total_value',
        period: 'day',
        timeframe: 'this_month',
      })
      for (const item of (totals && (totals.data || totals)) || []) {
        if (item && item.name) {
          monthly[item.name] = toNumber(item.total_value && item.total_value.value)
        }
      }
    } catch (e) {
      console.warn('ig_sync_3h: totais do mês falharam', e && e.message)
    }

    // Guarda métricas mensais junto do snapshot
    try {
      const rec = $app.findFirstRecordByFilter('ig_account_snapshot', 'username = {:u}', {
        u: IG_USERNAME,
      })
      const payload = JSON.parse(rec.getString('payload') || '{}')
      payload.monthly_metrics = monthly
      rec.set('payload', JSON.stringify(payload))
      $app.save(rec)
    } catch (e) {
      console.warn('ig_sync_3h: merge de métricas mensais falhou', e && e.message)
    }

    // 4. Mídias reais
    let mediaSynced = 0
    try {
      const data = execTool('INSTAGRAM_GET_IG_USER_MEDIA', {
        ig_user_id: IG_USER_ID,
        fields: MEDIA_FIELDS,
        limit: MAX_MEDIA_PAGE,
      })
      const items = (data && data.data) || []
      if (!Array.isArray(items)) throw new Error('Resposta inesperada de mídias')
      for (const m of items) {
        if (mediaSynced >= MAX_MEDIA) break
        if (!m || !m.id || !m.timestamp) continue
        const ts = toDate(m.timestamp)
        if (!ts) continue
        const values = {
          caption: m.caption || '',
          media_type: m.media_type || '',
          media_product_type: m.media_product_type || '',
          media_url: m.media_url || '',
          thumbnail_url: m.thumbnail_url || m.media_url || '',
          permalink: m.permalink || '',
          timestamp: ts,
          like_count: toNumber(m.like_count),
          comments_count: toNumber(m.comments_count),
        }
        try {
          const existing = $app.findFirstRecordByFilter('ig_media_cache', 'ig_media_id = {:id}', {
            id: m.id,
          })
          for (const [k, v] of Object.entries(values)) existing.set(k, v)
          $app.save(existing)
        } catch (_) {
          const rec = new Record($app.findCollectionByNameOrId('ig_media_cache'))
          rec.set('ig_media_id', m.id)
          for (const [k, v] of Object.entries(values)) rec.set(k, v)
          $app.save(rec)
        }
        mediaSynced++
      }
    } catch (e) {
      console.warn('ig_sync_3h: mídias falharam', e && e.message)
    }

    console.log(
      'ig_sync_3h ok',
      JSON.stringify({ media_synced: mediaSynced, days_inserted: daysInserted, monthly }),
    )
  } catch (e) {
    console.error('ig_sync_3h falhou', e && (e.message || e))
  }
})

// ---------- Rotas /backend/v1/instagram/* ----------

routerAdd(
  'GET',
  '/backend/v1/instagram/data',
  (e) => {
    const IG_USERNAME = 'autorola.brasil'
    const MAX_MEDIA = 12
    const MAX_SERIES = 30
    const toNumber = (value) => {
      const n = typeof value === 'string' ? parseFloat(value) : value
      return typeof n === 'number' && isFinite(n) ? n : null
    }
    let snapshot = null
    try {
      snapshot = $app.findFirstRecordByFilter('ig_account_snapshot', 'username = {:u}', {
        u: IG_USERNAME,
      })
    } catch (_) {
      // ainda não sincronizado
    }
    if (!snapshot) {
      return e.json(200, { profile: null, media: [], follower_series: [], synced_at: null })
    }
    const payload = JSON.parse(snapshot.getString('payload') || '{}')

    const mediaRecords = $app.findRecordsByFilter(
      'ig_media_cache',
      'ig_media_id != ""',
      '-timestamp',
      MAX_MEDIA,
      0,
    )
    const media = mediaRecords.map((r) => ({
      id: r.getString('ig_media_id'),
      caption: r.getString('caption'),
      media_type: r.getString('media_type'),
      media_product_type: r.getString('media_product_type'),
      media_url: r.getString('media_url'),
      thumbnail_url: r.getString('thumbnail_url'),
      permalink: r.getString('permalink'),
      timestamp: r.getString('timestamp'),
      like_count: r.get('like_count') === null ? null : r.getInt('like_count'),
      comments_count: r.get('comments_count') === null ? null : r.getInt('comments_count'),
    }))

    const dailyRecords = $app.findRecordsByFilter(
      'ig_follower_daily',
      'date != ""',
      'date',
      MAX_SERIES,
      0,
    )
    const follower_series = dailyRecords.map((r) => ({
      date: r.getString('date').slice(0, 10),
      follower_count: r.getInt('follower_count'),
    }))

    return e.json(200, {
      profile: payload,
      media,
      follower_series,
      synced_at: snapshot.getString('synced_at'),
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/instagram/sync',
  (e) => {
    const IG_USER_ID = '29542475718671207'
    const IG_USERNAME = 'autorola.brasil'
    const MEDIA_FIELDS =
      'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,username'
    const MAX_MEDIA = 12
    const MAX_MEDIA_PAGE = 100
    const execTool = (tool, args) => {
      const res = $connectors.executeAsOwner(tool, args)
      if (!res || res.successful !== true) {
        throw new Error(
          'Conector Instagram indisponível: ' + ((res && res.error) || 'resposta inválida'),
        )
      }
      return res.data
    }
    const toNumber = (value) => {
      const n = typeof value === 'string' ? parseFloat(value) : value
      return typeof n === 'number' && isFinite(n) ? n : null
    }
    const toDate = (value) => {
      if (typeof value !== 'string' || !value) return null
      const d = new Date(value)
      return isNaN(d.getTime()) ? null : d.toISOString().replace('T', ' ')
    }

    try {
      // 1. Perfil
      const profileData = execTool('INSTAGRAM_GET_USER_INFO', {
        ig_user_id: IG_USER_ID,
        fields:
          'id,user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count,biography,website',
      })
      if (!profileData || typeof profileData !== 'object')
        throw new Error('Resposta inesperada de perfil')

      const nowStr = new Date().toISOString().replace('T', ' ')
      let accountRec
      try {
        accountRec = $app.findFirstRecordByFilter('ig_account_snapshot', 'username = {:u}', {
          u: IG_USERNAME,
        })
      } catch (_) {
        accountRec = new Record($app.findCollectionByNameOrId('ig_account_snapshot'))
        accountRec.set('username', IG_USERNAME)
      }
      accountRec.set('payload', JSON.stringify(profileData))
      const setTyped = (rec, d) => {
        if (!d || typeof d !== 'object') return
        rec.set('username', d.username || IG_USERNAME)
        rec.set('ig_user_id', String(d.id || IG_USER_ID))
        rec.set('name', d.name || '')
        rec.set('biography', d.biography || '')
        rec.set('website', d.website || '')
        rec.set('profile_picture_url', d.profile_picture_url || '')
        rec.set('account_type', d.account_type || '')
        const followers = toNumber(d.followers_count)
        const media = toNumber(d.media_count)
        const follows = toNumber(d.follows_count)
        if (followers !== null) rec.set('followers_count', followers)
        if (media !== null) rec.set('media_count', media)
        if (follows !== null) rec.set('follows_count', follows)
      }
      setTyped(accountRec, profileData)
      accountRec.set('synced_at', nowStr)
      $app.save(accountRec)

      // 2. Série diária de seguidores
      let daysInserted = 0
      try {
        const series = execTool('INSTAGRAM_GET_USER_INSIGHTS', {
          ig_user_id: IG_USER_ID,
          metric: ['follower_count', 'reach'],
          metric_type: 'time_series',
          period: 'day',
        })
        const first = series && (series[0] || (series.data && series.data[0]))
        const rows = (first && first.values) || []
        // value 0 = métrica indisponível p/ conta com < 30 dias — não inventar
        const isReal = (v) => v !== null && v > 0
        for (const row of rows) {
          const value = toNumber(row.value)
          if (!row.date || !isReal(value)) continue
          const dayDate = toDate(row.date + 'T00:00:00Z')
          if (!dayDate) continue
          try {
            $app.findFirstRecordByFilter('ig_follower_daily', 'date = {:d}', { d: dayDate })
            continue
          } catch (_) {
            const rec = new Record($app.findCollectionByNameOrId('ig_follower_daily'))
            rec.set('date', dayDate)
            rec.set('follower_count', value)
            $app.save(rec)
            daysInserted++
          }
        }
      } catch (err) {
        console.warn('ig sync manual: série de follower_count falhou', err && err.message)
      }

      // 3. Totais do mês
      const monthly = {}
      try {
        const totals = execTool('INSTAGRAM_GET_USER_INSIGHTS', {
          ig_user_id: IG_USER_ID,
          metric: ['views', 'profile_views'],
          metric_type: 'total_value',
          period: 'day',
          timeframe: 'this_month',
        })
        for (const item of (totals && (totals.data || totals)) || []) {
          if (item && item.name) {
            monthly[item.name] = toNumber(item.total_value && item.total_value.value)
          }
        }
      } catch (err) {
        console.warn('ig sync manual: totais do mês falharam', err && err.message)
      }

      try {
        const rec = $app.findFirstRecordByFilter('ig_account_snapshot', 'username = {:u}', {
          u: IG_USERNAME,
        })
        const payload = JSON.parse(rec.getString('payload') || '{}')
        payload.monthly_metrics = monthly
        rec.set('payload', JSON.stringify(payload))
        $app.save(rec)
      } catch (err) {
        console.warn('ig sync manual: merge mensal falhou', err && err.message)
      }

      // 4. Mídias
      let mediaSynced = 0
      const data = execTool('INSTAGRAM_GET_IG_USER_MEDIA', {
        ig_user_id: IG_USER_ID,
        fields: MEDIA_FIELDS,
        limit: MAX_MEDIA_PAGE,
      })
      const items = (data && data.data) || []
      if (!Array.isArray(items)) throw new Error('Resposta inesperada de mídias')
      for (const m of items) {
        if (mediaSynced >= MAX_MEDIA) break
        if (!m || !m.id || !m.timestamp) continue
        const ts = toDate(m.timestamp)
        if (!ts) continue
        const values = {
          caption: m.caption || '',
          media_type: m.media_type || '',
          media_product_type: m.media_product_type || '',
          media_url: m.media_url || '',
          thumbnail_url: m.thumbnail_url || m.media_url || '',
          permalink: m.permalink || '',
          timestamp: ts,
          like_count: toNumber(m.like_count),
          comments_count: toNumber(m.comments_count),
        }
        try {
          const existing = $app.findFirstRecordByFilter('ig_media_cache', 'ig_media_id = {:id}', {
            id: m.id,
          })
          for (const [k, v] of Object.entries(values)) existing.set(k, v)
          $app.save(existing)
        } catch (_) {
          const rec = new Record($app.findCollectionByNameOrId('ig_media_cache'))
          rec.set('ig_media_id', m.id)
          for (const [k, v] of Object.entries(values)) rec.set(k, v)
          $app.save(rec)
        }
        mediaSynced++
      }

      return e.json(200, {
        username: IG_USERNAME,
        profile_synced: true,
        media_synced: mediaSynced,
        days_inserted: daysInserted,
        monthly_metrics: monthly,
        synced_at: new Date().toISOString(),
      })
    } catch (err) {
      console.error('ig sync manual falhou', err && (err.message || err))
      return e.json(502, {
        error: 'Falha ao sincronizar com o Instagram',
        detail: String((err && err.message) || err),
      })
    }
  },
  $apis.requireAuth(),
)
