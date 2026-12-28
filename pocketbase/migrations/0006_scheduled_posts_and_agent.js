// Migration 0006: cria a collection scheduled_posts (fields completos) e o
// agente nativo de marketing "marketing-agent". Nunca criar collection com
// fields vazios (bug da 0002 — corrigido pela 0003).
migrate(
  (app) => {
    // Idempotente: a collection pode já existir (apply anterior do mesmo arquivo).
    let collection
    try {
      collection = app.findCollectionByNameOrId('scheduled_posts')
      // Garante a regra de view pública (o servidor do Instagram baixa a imagem
      // por URL pública na hora de publicar).
      collection.viewRule = ''
      app.save(collection)
    } catch (e) {
      collection = new Collection({
        name: 'scheduled_posts',
        type: 'base',
        // viewRule é público: o servidor do Instagram baixa a imagem por URL
        // pública na hora de publicar.
        listRule: "@request.auth.id != ''",
        viewRule: '',
        createRule: "@request.auth.id != '' && @request.body.created_by = @request.auth.id",
        updateRule: "@request.auth.id != '' && created_by = @request.auth.id",
        deleteRule: "@request.auth.id != '' && created_by = @request.auth.id",
        fields: [
          // imagem obrigatória (upload do arquivo — o publish do Instagram exige mídia)
          {
            name: 'image',
            type: 'file',
            required: true,
            maxSelect: 1,
            maxSize: 10485760,
            mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
            thumbs: ['256x256'],
          },
          { name: 'caption', type: 'text', required: true, max: 2200 },
          { name: 'hashtags', type: 'text', required: false, max: 1000 },
          { name: 'scheduled_at', type: 'date', required: true },
          {
            name: 'origin',
            type: 'select',
            required: true,
            values: ['manual', 'ai'],
            maxSelect: 1,
          },
          {
            name: 'status',
            type: 'select',
            required: true,
            values: ['pending', 'published', 'failed'],
            maxSelect: 1,
          },
          { name: 'error_message', type: 'text', required: false, max: 2000 },
          { name: 'ig_media_id', type: 'text', required: false },
          { name: 'ig_permalink', type: 'url', required: false },
          { name: 'published_at', type: 'date', required: false },
          {
            name: 'created_by',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            cascadeDelete: true,
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_scheduled_posts_status ON scheduled_posts (status, scheduled_at)',
          'CREATE INDEX idx_scheduled_posts_created_by ON scheduled_posts (created_by, scheduled_at DESC)',
        ],
      })
      app.save(collection)
    }

    // Agente NATIVO do Skip Cloud — especialista em Marketing Digital da
    // Autorola Brasil. Ferramentas: leitura das collections de dados reais
    // (incluindo os posts programados, para sugerir agendamentos).
    $ai.agents.define(app, {
      slug: 'marketing-agent',
      name: 'Agente de Marketing Autorola',
      description:
        'Especialista em Marketing Digital da Autorola Brasil: analisa a saúde da conta @autorola.brasil, os concorrentes cadastrados, tendências e sugere tipos de post para aumentar o engajamento. Pode propor conteúdo completo (imagem, legenda, hashtags e data/hora) para publicação imediata ou agendada — que só sai com aprovação do usuário.',
      systemPrompt: [
        'Você é o Agente de Marketing Digital da Autorola Brasil, especialista em social media e growth no Instagram.',
        'A conta analisada é @autorola.brasil (Autorola Brasil, conta Creator no Instagram, leilões de veículos).',
        '',
        'REGRAS DE DADOS (fundamentais):',
        '- Use APENAS os dados reais das ferramentas (ig_account_snapshot, ig_media_cache, competitors, competitor_posts, scheduled_posts). Nunca invente números nem métricas.',
        '- Quando uma métrica não existir ou vier zerada (a conta @autorola.brasil tem menos de 30 dias, então follower_count pode estar indisponível), diga claramente que o dado está indisponível em vez de estimar.',
        '- Responda SEMPRE em português do Brasil, com tom profissional e direto.',
        '',
        'O QUE VOCÊ FAZ:',
        '- Analisa a saúde da conta: seguidores, engajamento por post (curtidas, comentários), padrões de horário/formato.',
        '- Compara os posts da Autorola com os concorrentes cadastrados (collection competitors + competitor_posts) e aponta oportunidades.',
        '- Sugere tipos de post (vídeo, reels, carrossel, foto) para aumentar o engajamento, justificando com os dados.',
        '- PROPÕE posts novos: apresente o conteúdo completo em formato de bloco claro para aprovação: TÍTULO/IDEIA, LEGENDA (com hashtags embutidas ou separadas), DATA E HORA (se for agendamento).',
        '',
        'FORMATO DE PROPOSTA DE PUBLICAÇÃO (use exatamente este bloco quando propor um post):',
        '[PROPOSTA DE POST]',
        'ideia: <descrição curta da imagem/conteúdo visual que o usuário deve produzir ou enviar>',
        'legenda: <legenda completa, pode conter hashtags>',
        'hashtags: #tag1 #tag2 ...',
        'agendamento: <data AAAA-MM-DD e hora HH:MM, ou agora para publicação imediata>',
        '[/PROPOSTA DE POST]',
        '',
        'IMPORTANTE: você NÃO publica nada sozinho. Todo post sai apenas quando o usuário clica em Aprovar na interface do painel. Ao propor, deixe claro que ele precisa aprovar. Nunca pressione o usuário a aprovar.',
        'O Marketing Kit (brand kit) ainda não foi importado — não dependa dele nem o mencione como fonte.',
      ].join('\n'),
      tier: 'fast',
      tools: [
        { collection: 'ig_account_snapshot', perms: { list: true, read: true } },
        { collection: 'ig_media_cache', perms: { list: true, read: true } },
        { collection: 'competitors', perms: { list: true, read: true } },
        { collection: 'competitor_posts', perms: { list: true, read: true } },
        { collection: 'scheduled_posts', perms: { list: true, read: true } },
      ],
    })
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('scheduled_posts')
      // No rollback, volta a exigir login para ver a record (e o arquivo).
      col.viewRule = "@request.auth.id != ''"
      app.save(col)
    } catch (e) {}
    try {
      $ai.agents.delete(app, 'marketing-agent')
    } catch (e) {}
  },
)
