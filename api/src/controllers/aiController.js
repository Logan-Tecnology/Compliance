const pool = require('../config/database');
const env = require('../config/env');
const cryptoService = require('../services/cryptoService');
const aiService = require('../services/aiService');
const auditService = require('../services/auditService');
const { assertSafeExternalUrl } = require('../services/urlSafetyService');

const MAX_TOKENS_MIN = 64;
const MAX_TOKENS_MAX = 8192;
const AI_DAILY_USER_LIMIT = Math.max(5, parseInt(process.env.AI_DAILY_USER_LIMIT || '50', 10) || 50);
const AI_DAILY_CLIENT_LIMIT = Math.max(20, parseInt(process.env.AI_DAILY_CLIENT_LIMIT || '300', 10) || 300);

async function checkDailyAiQuota(user) {
  if (!user || user.role === 'ADMIN') return { allowed: true };
  const clientId = user.clients?.[0] || null;
  const [userRes, clientRes] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS cnt FROM audit_logs
       WHERE user_id = $1 AND module = 'ia' AND action = 'ai_generated' AND created_at >= NOW() - interval '24 hours'`,
      [user.id]
    ),
    clientId
      ? pool.query(
          `SELECT COUNT(*)::int AS cnt FROM audit_logs
           WHERE client_id = $1 AND module = 'ia' AND action = 'ai_generated' AND created_at >= NOW() - interval '24 hours'`,
          [clientId]
        )
      : Promise.resolve({ rows: [{ cnt: 0 }] }),
  ]);
  if ((userRes.rows[0]?.cnt || 0) >= AI_DAILY_USER_LIMIT) {
    return { allowed: false, message: `Limite diário de ${AI_DAILY_USER_LIMIT} requisições de IA por usuário atingido.` };
  }
  if (clientId && (clientRes.rows[0]?.cnt || 0) >= AI_DAILY_CLIENT_LIMIT) {
    return { allowed: false, message: `Limite diário de ${AI_DAILY_CLIENT_LIMIT} requisições de IA da empresa atingido.` };
  }
  return { allowed: true };
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

async function loadConfigRow() {
  const result = await pool.query('SELECT * FROM ai_config WHERE id = $1', ['default']);
  return result.rows[0] || null;
}

async function getConfig(req, res) {
  try {
    const row = await loadConfigRow();
    return res.json({
      provider: row?.provider || env.ai.provider || 'openai',
      model: row?.model || env.ai.model || '',
      endpoint: row?.endpoint || env.ai.endpoint || '',
      temperature: row?.temperature ?? 0.7,
      max_tokens: row?.max_tokens ?? 4096,
      custom_settings: row?.custom_settings || {},
      hasApiKey: Boolean(row?.encrypted_api_key || env.ai.apiKey),
    });
  } catch (err) {
    console.error('[AI:getConfig]', err);
    return res.status(500).json({ error: 'Erro ao carregar configuração de IA.' });
  }
}

async function saveConfig(req, res) {
  try {
    const { provider, model, apiKey, endpoint, temperature, max_tokens, custom_settings } = req.body || {};
    if (!provider || !model) return res.status(400).json({ error: 'Provedor e modelo são obrigatórios.' });

    let safeEndpoint = null;
    if (endpoint && String(endpoint).trim()) {
      safeEndpoint = await assertSafeExternalUrl(String(endpoint).trim(), 'Endpoint de IA');
    }

    const current = await loadConfigRow();
    let encrypted = current?.encrypted_api_key || null;
    let iv = current?.iv || null;
    let authTag = current?.auth_tag || null;
    if (apiKey) {
      const enc = cryptoService.encryptText(String(apiKey));
      encrypted = enc.encrypted;
      iv = enc.iv;
      authTag = enc.authTag;
    }
    if (!encrypted) return res.status(400).json({ error: 'Informe a chave de API.' });

    const safeTemp = clampNumber(temperature, 0, 2, 0.7);
    const safeMaxTokens = Math.round(clampNumber(max_tokens, MAX_TOKENS_MIN, MAX_TOKENS_MAX, 4096));

    await pool.query(
      `INSERT INTO ai_config (id, provider, model, encrypted_api_key, iv, auth_tag, endpoint, temperature, max_tokens, custom_settings, updated_at)
       VALUES ('default', $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
       ON CONFLICT (id) DO UPDATE SET
         provider = EXCLUDED.provider,
         model = EXCLUDED.model,
         encrypted_api_key = EXCLUDED.encrypted_api_key,
         iv = EXCLUDED.iv,
         auth_tag = EXCLUDED.auth_tag,
         endpoint = EXCLUDED.endpoint,
         temperature = EXCLUDED.temperature,
         max_tokens = EXCLUDED.max_tokens,
         custom_settings = EXCLUDED.custom_settings,
         updated_at = NOW()`,
      [provider, model, encrypted, iv, authTag, safeEndpoint, safeTemp, safeMaxTokens, JSON.stringify(custom_settings || {})]
    );
    await auditService.recordAudit({
      req,
      module: 'ia',
      action: 'ai_config_updated',
      resourceType: 'ai_config',
      resourceId: 'default',
      metadata: { provider, model, hasCustomEndpoint: Boolean(safeEndpoint) },
    });
    return res.json({ success: true, message: 'Configuração de IA salva.' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[AI:saveConfig]', err);
    return res.status(500).json({ error: 'Erro ao salvar configuração de IA.' });
  }
}

async function testConnection(req, res) {
  try {
    const { provider, model, apiKey, endpoint } = req.body || {};
    const row = await loadConfigRow();
    const effectiveProvider = provider || row?.provider || env.ai.provider || 'openai';
    const effectiveModel = model || row?.model || env.ai.model;
    if (!effectiveModel) return res.status(400).json({ error: 'Informe o modelo.' });

    const rawEndpoint = endpoint || row?.endpoint || env.ai.endpoint;
    const safeEndpoint = rawEndpoint ? await assertSafeExternalUrl(String(rawEndpoint).trim(), 'Endpoint de IA') : null;

    let effectiveKey = apiKey;
    if (!effectiveKey) {
      if (!row?.encrypted_api_key) return res.status(400).json({ error: 'Nenhuma chave de API configurada.' });
      effectiveKey = cryptoService.decryptText(row.encrypted_api_key, row.iv, row.auth_tag);
    }

    const answer = await aiService.executarChamadaIa(
      effectiveProvider,
      effectiveModel,
      effectiveKey,
      safeEndpoint,
      'Responda apenas: conexão ok.',
      'Você é um teste de conexão.',
      0,
      32
    );
    await auditService.recordAudit({
      req,
      module: 'ia',
      action: 'ai_connection_tested',
      resourceType: 'ai_config',
      resourceId: 'default',
      metadata: { provider: effectiveProvider, model: effectiveModel },
    });
    return res.json({ success: true, message: 'Conexão bem-sucedida.', resposta: answer });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[AI:test]', err);
    return res.status(502).json({ error: 'Falha na conexão com o provedor de IA.' });
  }
}

async function generate(req, res) {
  try {
    const { prompt, systemPrompt, temperature, maxTokens } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt é obrigatório.' });
    }
    if (prompt.length > 50000) return res.status(400).json({ error: 'Prompt muito longo.' });
    if (systemPrompt && (typeof systemPrompt !== 'string' || systemPrompt.length > 10000)) {
      return res.status(400).json({ error: 'System prompt inválido ou muito longo.' });
    }

    const quota = await checkDailyAiQuota(req.user);
    if (!quota.allowed) {
      return res.status(429).json({ error: quota.message, code: 'AI_QUOTA_EXCEEDED' });
    }

    const row = await loadConfigRow();
    if (!row?.encrypted_api_key && !env.ai.apiKey) {
      return res.status(400).json({ error: 'Modelo de IA ainda não configurado.' });
    }
    const apiKey = row?.encrypted_api_key
      ? cryptoService.decryptText(row.encrypted_api_key, row.iv, row.auth_tag)
      : env.ai.apiKey;

    const safeTemp = clampNumber(temperature ?? row?.temperature, 0, 2, 0.7);
    const safeMaxTokens = Math.round(clampNumber(maxTokens ?? row?.max_tokens, MAX_TOKENS_MIN, MAX_TOKENS_MAX, 4096));

    const result = await aiService.executarChamadaIa(
      row?.provider || env.ai.provider || 'openai',
      row?.model || env.ai.model,
      apiKey,
      row?.endpoint || env.ai.endpoint,
      prompt,
      systemPrompt || '',
      safeTemp,
      safeMaxTokens
    );
    await auditService.recordAudit({
      req,
      clientId: req.user?.clients?.[0] || null,
      module: 'ia',
      action: 'ai_generated',
      metadata: {
        provider: row?.provider || env.ai.provider || 'openai',
        model: row?.model || env.ai.model,
        promptChars: prompt.length,
        maxTokens: safeMaxTokens,
      },
    });
    return res.json({
      success: true,
      result,
      provider: row?.provider || env.ai.provider || 'openai',
      model: row?.model || env.ai.model,
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[AI:generate]', err);
    return res.status(502).json({ error: 'Falha ao gerar resposta com IA.' });
  }
}

module.exports = { getConfig, saveConfig, testConnection, generate };
