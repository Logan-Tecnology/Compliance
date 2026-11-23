#!/usr/bin/env node
/**
 * Backup diário criptografado do PostgreSQL do Logan Compliance para Cloudflare R2.
 *
 * - Gera dump SQL comprimido (gzip) via pg_dump ou stream de entrada (--stdin)
 * - Criptografa com AES-256-GCM usando ENCRYPTION_KEY (formato: magic(4) + iv(12) + authTag(16) + ciphertext)
 * - Envia para o bucket R2 em backups/db/compliance_YYYYMMDD_HHMMSS.sql.gz.enc
 * - Mantém retenção configurável (BACKUP_RETENTION_DAYS, padrão 30 arquivos)
 *
 * Exemplo via cron (no host):
 *   0 3 * * * root docker exec compliance-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | docker exec -i compliance-api node scripts/backup-db-to-r2.js --stdin
 */

const crypto = require('crypto');
const zlib = require('zlib');
const { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const env = require('../src/config/env');

const MAGIC = Buffer.from('LCBK'); // Logan Compliance Backup v1
const RETENTION_COUNT = Math.max(7, parseInt(process.env.BACKUP_RETENTION_COUNT || '30', 10) || 30);
const PREFIX = 'backups/db/';

function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks)));
    process.stdin.on('error', reject);
  });
}

function encryptBackup(plainBuffer) {
  const compressed = zlib.gzipSync(plainBuffer, { level: 9 });
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, iv, authTag, encrypted]);
}

function decryptBackup(payloadBuffer) {
  if (!payloadBuffer || payloadBuffer.length < 32 || !payloadBuffer.subarray(0, 4).equals(MAGIC)) {
    throw new Error('Formato de backup inválido.');
  }
  const iv = payloadBuffer.subarray(4, 16);
  const authTag = payloadBuffer.subarray(16, 32);
  const ciphertext = payloadBuffer.subarray(32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', env.encryptionKey, iv);
  decipher.setAuthTag(authTag);
  const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return zlib.gunzipSync(compressed);
}

async function run() {
  if (!process.argv.includes('--stdin')) {
    console.error('Uso: pg_dump ... | node scripts/backup-db-to-r2.js --stdin');
    process.exit(1);
  }
  if (!env.r2.endpoint || !env.r2.bucketName || !env.r2.accessKeyId || !env.r2.secretAccessKey) {
    throw new Error('Cloudflare R2 não configurado no ambiente.');
  }

  const dumpBuffer = await readStdin();
  if (!dumpBuffer.length) {
    throw new Error('Dump recebido via stdin está vazio.');
  }

  const encryptedPayload = encryptBackup(dumpBuffer);
  const sha256 = crypto.createHash('sha256').update(encryptedPayload).digest('hex');

  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  const key = `${PREFIX}compliance_${stamp}Z.sql.gz.enc`;

  const s3 = new S3Client({
    region: env.r2.region || 'auto',
    endpoint: env.r2.endpoint,
    credentials: {
      accessKeyId: env.r2.accessKeyId,
      secretAccessKey: env.r2.secretAccessKey,
    },
  });

  await s3.send(new PutObjectCommand({
    Bucket: env.r2.bucketName,
    Key: key,
    Body: encryptedPayload,
    ContentLength: encryptedPayload.length,
    ContentType: 'application/octet-stream',
    Metadata: {
      'backup-format': 'pg_dump-gzip-aes256gcm-v1',
      'sha256': sha256,
      'plain-bytes': String(dumpBuffer.length),
    },
  }));

  // Retenção: mantém os RETENTION_COUNT backups mais recentes
  const listed = await s3.send(new ListObjectsV2Command({
    Bucket: env.r2.bucketName,
    Prefix: PREFIX,
    MaxKeys: 500,
  }));
  const items = (listed.Contents || [])
    .filter((obj) => obj.Key && obj.Key.endsWith('.sql.gz.enc'))
    .sort((a, b) => new Date(b.LastModified).getTime() - new Date(a.LastModified).getTime());

  let pruned = 0;
  for (const old of items.slice(RETENTION_COUNT)) {
    await s3.send(new DeleteObjectCommand({ Bucket: env.r2.bucketName, Key: old.Key }));
    pruned += 1;
  }

  console.log(JSON.stringify({
    status: 'ok',
    key,
    plainBytes: dumpBuffer.length,
    encryptedBytes: encryptedPayload.length,
    sha256,
    retained: Math.min(items.length, RETENTION_COUNT),
    pruned,
  }));
}

if (require.main === module) {
  run().catch((err) => {
    console.error('[BACKUP:R2] Falha:', err.message);
    process.exit(1);
  });
}

module.exports = { encryptBackup, decryptBackup };
