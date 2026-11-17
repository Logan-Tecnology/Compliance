// Conversão de documentos suportados pelo Docling para Markdown.

const env = require('../config/env');

const DOCLING_URL = (env.docling.url || 'http://compliance-docling:8000').replace(/\/$/, '');

function isConfigured() {
  return Boolean(DOCLING_URL);
}

async function convertToMarkdown(buffer, filename, contentType = 'application/octet-stream') {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: contentType }), filename || 'documento');

  const resp = await fetch(`${DOCLING_URL}/convert`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(env.docling.timeoutMs),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Docling (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  return data.markdown || '';
}

module.exports = {
  isConfigured,
  convertToMarkdown,
};
