const crypto = require('crypto');
const env = require('../config/env');

function encryptText(text) {
  if (!text) return null;
  // Nonce padrão de 12 bytes (96 bits) recomendado pelo NIST para AES-256-GCM
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return {
    encrypted,
    iv: iv.toString('hex'),
    authTag
  };
}

function decryptText(encryptedText, ivHex, authTagHex) {
  if (!encryptedText || !ivHex || !authTagHex) return null;
  // Compatível tanto com IVs de 12 bytes quanto com IVs legados de 16 bytes
  const decipher = crypto.createDecipheriv('aes-256-gcm', env.encryptionKey, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

module.exports = {
  encryptText,
  decryptText
};
