const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { createReadStream, createWriteStream } = require('fs');
const env = require('../config/env');

let s3Client = null;
if (!['local', 'r2'].includes(env.storage.driver)) throw new Error('STORAGE_DRIVER precisa ser "local" ou "r2".');
const driver = env.storage.driver;
const rootPath = path.resolve(env.storage.localPath);

function getS3Client() {
  if (!s3Client && env.r2.endpoint && env.r2.accessKeyId && env.r2.secretAccessKey) {
    const { S3Client } = require('@aws-sdk/client-s3');
    s3Client = new S3Client({
      region: env.r2.region || 'auto',
      requestHandler: { connectionTimeout: 10000, requestTimeout: 60000 },
      maxAttempts: 2,
      endpoint: env.r2.endpoint,
      credentials: { accessKeyId: env.r2.accessKeyId, secretAccessKey: env.r2.secretAccessKey },
    });
  }
  return s3Client;
}

function getDriver() { return driver; }
function isConfigured() {
  return driver === 'local' || Boolean(env.r2.endpoint && env.r2.bucketName && env.r2.accessKeyId && env.r2.secretAccessKey);
}

function resolveKey(key) {
  if (typeof key !== 'string' || !key.trim() || key.includes('\\') || key.startsWith('/')) {
    throw new Error('Chave de arquivo inválida.');
  }
  const segments = key.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..' || segment.includes('\0')) || segments[0] === '.gestor-meta') {
    throw new Error('Chave de arquivo inválida.');
  }
  const target = path.resolve(rootPath, ...segments);
  if (target !== rootPath && !target.startsWith(`${rootPath}${path.sep}`)) throw new Error('Chave de arquivo inválida.');
  return target;
}

function metadataPath(key) {
  const digest = crypto.createHash('sha256').update(key).digest('hex');
  return path.join(rootPath, '.gestor-meta', digest.slice(0, 2), `${digest}.json`);
}

async function putLocalObject(key, body, { contentType, metadata } = {}) {
  const filePath = resolveKey(key);
  const metaPath = metadataPath(key);
  await fs.mkdir(path.dirname(filePath), { recursive: true, mode: 0o750 });
  await fs.mkdir(path.dirname(metaPath), { recursive: true, mode: 0o750 });
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  const tempMetaPath = `${metaPath}.${crypto.randomUUID()}.tmp`;
  const meta = { contentType: contentType || 'application/octet-stream', metadata: metadata || {}, lastModified: new Date().toISOString() };
  try {
    await fs.writeFile(tempPath, body, { mode: 0o640, flag: 'wx' });
    await fs.writeFile(tempMetaPath, JSON.stringify(meta), { mode: 0o640, flag: 'wx' });
    await fs.rename(tempPath, filePath);
    await fs.rename(tempMetaPath, metaPath);
  } catch (error) {
    await Promise.all([fs.unlink(tempPath).catch(() => {}), fs.unlink(tempMetaPath).catch(() => {})]);
    throw error;
  }
  return { key, size: body.length, contentType: meta.contentType, lastModified: new Date(meta.lastModified) };
}

async function putLocalObjectStream(key, body, { contentType, metadata } = {}) {
  const filePath = resolveKey(key);
  const metaPath = metadataPath(key);
  await fs.mkdir(path.dirname(filePath), { recursive: true, mode: 0o750 });
  await fs.mkdir(path.dirname(metaPath), { recursive: true, mode: 0o750 });
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  const tempMetaPath = `${metaPath}.${crypto.randomUUID()}.tmp`;
  try {
    await pipeline(body, createWriteStream(tempPath, { mode: 0o640, flags: 'wx' }));
    await fs.rename(tempPath, filePath);
    const meta = { contentType: contentType || 'application/octet-stream', metadata: metadata || {}, lastModified: new Date().toISOString() };
    await fs.writeFile(tempMetaPath, JSON.stringify(meta), { mode: 0o640, flag: 'wx' });
    await fs.rename(tempMetaPath, metaPath);
  } catch (error) {
    await Promise.all([fs.unlink(tempPath).catch(() => {}), fs.unlink(tempMetaPath).catch(() => {})]);
    throw error;
  }
}

async function localObjectExists(key) {
  try { return (await fs.stat(resolveKey(key))).isFile(); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

function inferContentType(key) {
  const ext = path.extname(key).toLowerCase();
  return ({ '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.json': 'application/json' })[ext] || 'application/octet-stream';
}

async function getLocalObject(key) {
  const filePath = resolveKey(key);
  const metaPath = metadataPath(key);
  const stat = await fs.stat(filePath);
  if (!stat.isFile()) {
    const error = new Error('Arquivo não encontrado.'); error.code = 'ENOENT'; throw error;
  }
  let meta = {};
  try { meta = JSON.parse(await fs.readFile(metaPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return {
    ContentType: meta.contentType || inferContentType(key),
    ContentLength: stat.size,
    LastModified: stat.mtime,
    Metadata: meta.metadata || {},
    Body: createReadStream(filePath),
  };
}

async function deleteLocalObject(key) {
  const filePath = resolveKey(key);
  const metaPath = metadataPath(key);
  try { await fs.unlink(filePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  try { await fs.unlink(metaPath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function listLocalObjects({ prefix = '', delimiter = '', maxKeys = 100 } = {}) {
  if (prefix && (prefix.startsWith('/') || prefix.includes('\\') || prefix.split('/').some((part) => part === '..' || part === '.'))) {
    throw new Error('Prefix inválido.');
  }
  if (prefix.split('/').includes('.gestor-meta')) throw new Error('Prefix inválido.');
  const basePath = prefix ? path.resolve(rootPath, ...prefix.split('/').filter(Boolean)) : rootPath;
  if (basePath !== rootPath && !basePath.startsWith(`${rootPath}${path.sep}`)) throw new Error('Prefix inválido.');
  const contents = [];
  const common = new Set();
  async function walk(dir, relative = '') {
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
    for (const entry of entries) {
      if (entry.isSymbolicLink() || (!relative && entry.name === '.gestor-meta') || (!entry.isDirectory() && entry.name.endsWith('.tmp'))) continue;
      const relativeKey = relative ? `${relative}/${entry.name}` : entry.name;
      if (delimiter && entry.isDirectory()) {
        common.add(`${relativeKey}/`);
        continue;
      }
      if (entry.isDirectory()) await walk(path.join(dir, entry.name), relativeKey);
      else {
        const fileStat = await fs.stat(path.join(dir, entry.name));
        contents.push({ Key: relativeKey, Size: fileStat.size, LastModified: fileStat.mtime });
      }
    }
  }
  await walk(basePath, prefix.replace(/\/$/, ''));
  contents.sort((a, b) => a.Key.localeCompare(b.Key));
  const folders = [...common].sort();
  const allCount = contents.length + folders.length;
  const limited = contents.slice(0, maxKeys);
  const limitedFolders = folders.slice(0, Math.max(0, maxKeys - limited.length));
  return { Contents: limited, CommonPrefixes: limitedFolders.map((Prefix) => ({ Prefix })), KeyCount: Math.min(allCount, maxKeys), IsTruncated: allCount > maxKeys };
}

async function putObject(key, body, options = {}) {
  if (driver === 'local') return putLocalObject(key, body, options);
  const { PutObjectCommand } = require('@aws-sdk/client-s3');
  const client = getS3Client();
  if (!client || !isConfigured()) throw new Error('Armazenamento não configurado.');
  await client.send(new PutObjectCommand({ Bucket: env.r2.bucketName, Key: key, Body: body, ContentType: options.contentType, Metadata: options.metadata }));
  return { key, size: body.length, contentType: options.contentType };
}

async function getObject(key) {
  if (driver === 'local') return getLocalObject(key);
  const { GetObjectCommand } = require('@aws-sdk/client-s3');
  const client = getS3Client();
  if (!client || !isConfigured()) throw new Error('Armazenamento não configurado.');
  return client.send(new GetObjectCommand({ Bucket: env.r2.bucketName, Key: key }));
}

async function deleteObject(key) {
  if (driver === 'local') return deleteLocalObject(key);
  const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
  const client = getS3Client();
  if (!client || !isConfigured()) throw new Error('Armazenamento não configurado.');
  await client.send(new DeleteObjectCommand({ Bucket: env.r2.bucketName, Key: key }));
}

module.exports = {
  getS3Client,
  getDriver,
  isConfigured,
  bucketName: env.r2.bucketName,
  publicBaseUrl: env.r2.publicBaseUrl,
  localPath: rootPath,
  putLocalObject,
  putLocalObjectStream,
  localObjectExists,
  getLocalObject,
  deleteLocalObject,
  listLocalObjects,
  putObject,
  getObject,
  deleteObject,
};
