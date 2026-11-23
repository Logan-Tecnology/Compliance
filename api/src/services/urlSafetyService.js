const dns = require('dns').promises;
const net = require('net');

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (Docker & private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.slice(7);
    if (net.isIP(mappedV4) === 4) return isPrivateIpv4(mappedV4);
    return true;
  }
  // fc00::/7 (unique local) and fe80::/10 (link-local) and ff00::/8 (multicast)
  if (/^(fc|fd|fe[89ab]|ff)/i.test(normalized)) return true;
  return false;
}

function isBlockedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) return isPrivateIpv6(ip);
  return true;
}

function isBlockedHostname(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localdomain')) return true;
  if (net.isIP(host)) return isBlockedIp(host);
  // Bloqueia hostnames sem ponto (ex.: nomes de containers Docker como compliance-db, gestor-api, redis)
  if (!host.includes('.')) return true;
  return false;
}

async function assertSafeExternalHost(hostname, label = 'Host') {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || isBlockedHostname(host)) {
    const err = new Error(`${label} inválido ou aponta para endereço interno não permitido.`);
    err.status = 400;
    throw err;
  }

  let records;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    const err = new Error(`Não foi possível resolver o ${label.toLowerCase()} informado.`);
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(records) || records.length === 0) {
    const err = new Error(`Não foi possível resolver o ${label.toLowerCase()} informado.`);
    err.status = 400;
    throw err;
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      const err = new Error(`${label} resolve para um endereço interno ou privado não permitido.`);
      err.status = 400;
      throw err;
    }
  }

  return host;
}

async function assertSafeExternalUrl(rawUrl, label = 'Endpoint') {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    const err = new Error(`${label} deve ser uma URL válida.`);
    err.status = 400;
    throw err;
  }

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    const err = new Error(`${label} deve usar protocolo HTTPS ou HTTP.`);
    err.status = 400;
    throw err;
  }

  if (parsed.username || parsed.password) {
    const err = new Error(`${label} não deve conter credenciais embutidas na URL.`);
    err.status = 400;
    throw err;
  }

  await assertSafeExternalHost(parsed.hostname, label);
  return parsed.toString();
}

module.exports = {
  isBlockedIp,
  isBlockedHostname,
  assertSafeExternalHost,
  assertSafeExternalUrl,
};
