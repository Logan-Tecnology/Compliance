const crypto = require('crypto');

const NODE_ENV = process.env.NODE_ENV || 'production';
const RAW_KEY = (process.env.ENCRYPTION_KEY || '').trim();

let encryptionKeyBuffer;
if (RAW_KEY) {
  const hexCandidate = Buffer.from(RAW_KEY, 'hex');
  if (hexCandidate.length === 32 && /^[0-9a-fA-F]{64}$/.test(RAW_KEY)) {
    encryptionKeyBuffer = hexCandidate;
  } else if (RAW_KEY.length >= 32) {
    encryptionKeyBuffer = crypto.createHash('sha256').update(RAW_KEY).digest();
  } else {
    throw new Error('ENCRYPTION_KEY inválida: informe uma chave de 32 bytes em hex (64 caracteres) ou >= 32 caracteres.');
  }
} else if (NODE_ENV === 'production') {
  throw new Error('ENCRYPTION_KEY é obrigatória em produção. Gere com: openssl rand -hex 32');
} else {
  console.warn('[CONFIG] ENCRYPTION_KEY não definida em desenvolvimento; usando chave efêmera em memória.');
  encryptionKeyBuffer = crypto.randomBytes(32);
}

function bool(value, fallback = false) {
  if (value === undefined) return fallback;
  return String(value).toLowerCase() === 'true' || String(value) === '1';
}

module.exports = {
  appName: 'Logan Compliance',
  port: parseInt(process.env.PORT, 10) || 3100,
  nodeEnv: NODE_ENV,
  appUrl: (process.env.APP_URL || 'https://compliance.logan.com.br').replace(/\/$/, ''),
  encryptionKey: encryptionKeyBuffer,
  cookie: {
    name: process.env.SESSION_COOKIE_NAME || 'compliance_session',
    secure: bool(process.env.COOKIE_SECURE, true),
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
    domain: process.env.COOKIE_DOMAIN || undefined,
  },
  database: {
    url: process.env.DATABASE_URL || `postgresql://${process.env.POSTGRES_USER || 'compliance'}:${process.env.POSTGRES_PASSWORD || 'compliance'}@${process.env.POSTGRES_HOST || 'compliance-db'}:${process.env.POSTGRES_PORT || 5432}/${process.env.POSTGRES_DB || 'compliance'}`,
    host: process.env.POSTGRES_HOST || 'compliance-db',
    port: parseInt(process.env.POSTGRES_PORT, 10) || 5432,
    user: process.env.POSTGRES_USER || 'compliance',
    password: process.env.POSTGRES_PASSWORD || 'compliance',
    database: process.env.POSTGRES_DB || 'compliance',
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    bucketName: process.env.R2_BUCKET_NAME || 'compliance-logan',
    endpoint: process.env.R2_ENDPOINT || '',
    region: process.env.R2_REGION || 'auto',
    s3ApiUrl: process.env.R2_S3_API_URL || '',
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL || '',
  },
  storage: {
    driver: (process.env.STORAGE_DRIVER || 'r2').toLowerCase(),
    localPath: process.env.STORAGE_LOCAL_PATH || '/var/lib/compliance/storage',
    hostPath: process.env.STORAGE_HOST_PATH || './storage',
    prefix: process.env.COMPLIANCE_STORAGE_PREFIX || 'compliance',
  },
  ai: {
    provider: process.env.AI_PROVIDER || null,
    model: process.env.AI_MODEL || null,
    apiKey: process.env.AI_API_KEY || null,
    endpoint: process.env.AI_ENDPOINT || null,
  },
  docling: {
    url: process.env.DOCLING_URL || 'http://compliance-docling:8000',
    timeoutMs: Math.min(300000, Math.max(5000, Number(process.env.DOCLING_TIMEOUT_MS) || 300000)),
  },
};
