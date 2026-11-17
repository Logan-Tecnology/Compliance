async function executarChamadaIa(provider, model, apiKey, endpoint, userPrompt, systemPrompt = '', temperature = 0.7, maxTokens = 4096, settings = {}) {
  provider = (provider || 'openai').toLowerCase();
  const timeoutMs = Math.min(120000, Math.max(5000, Number(settings.requestTimeoutMs) || 45000));
  const requestOptions = { signal: AbortSignal.timeout(timeoutMs) };

  // 1. Google Gemini (API Nativa do Gemini)
  if (provider === 'google' || provider === 'gemini') {
    const geminiUrl = endpoint || `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`;
    const url = geminiUrl.includes('?') ? `${geminiUrl}` : `${geminiUrl}?key=${apiKey}`;
    
    const parts = [{ text: (systemPrompt ? `${systemPrompt}\n\n` : '') + userPrompt }];
    if (Array.isArray(settings.images)) {
      for (const img of settings.images) {
        if (img && img.base64 && img.mimeType) {
          const rawBase64 = String(img.base64).replace(/^data:[^;]+;base64,/, '');
          parts.push({
            inlineData: {
              mimeType: img.mimeType,
              data: rawBase64
            }
          });
        }
      }
    }

    const body = {
      contents: [{
        parts
      }],
      generationConfig: {
        temperature: temperature,
        maxOutputTokens: maxTokens,
        topP: Number.isFinite(Number(settings.topP)) ? Number(settings.topP) : undefined
      }
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...requestOptions
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Erro Gemini (${resp.status}): ${errText}`);
    }

    const data = await resp.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  // 2. Anthropic Claude
  if (provider === 'anthropic' || provider === 'claude') {
    const claudeUrl = endpoint || 'https://api.anthropic.com/v1/messages';
    let userMessageContent;
    if (Array.isArray(settings.images) && settings.images.length > 0) {
      userMessageContent = [];
      for (const img of settings.images) {
        if (img && img.base64 && img.mimeType) {
          const rawBase64 = String(img.base64).replace(/^data:[^;]+;base64,/, '');
          userMessageContent.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: img.mimeType,
              data: rawBase64
            }
          });
        }
      }
      userMessageContent.push({ type: 'text', text: userPrompt });
    } else {
      userMessageContent = userPrompt;
    }

    const body = {
      model: model,
      max_tokens: maxTokens,
      temperature: temperature,
      messages: [{ role: 'user', content: userMessageContent }]
    };
    if (systemPrompt) body.system = systemPrompt;

    const resp = await fetch(claudeUrl, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json'
      },
      body: JSON.stringify(body),
      ...requestOptions
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Erro Claude (${resp.status}): ${errText}`);
    }

    const data = await resp.json();
    return data?.content?.[0]?.text || '';
  }

  // 3. OpenAI e compatíveis (Groq, DeepSeek, Ollama, vLLM, Custom)
  let baseUrl = endpoint;
  if (!baseUrl) {
    if (provider === 'groq') baseUrl = 'https://api.groq.com/openai/v1/chat/completions';
    else if (provider === 'deepseek') baseUrl = 'https://api.deepseek.com/chat/completions';
    else baseUrl = 'https://api.openai.com/v1/chat/completions';
  } else if (!baseUrl.endsWith('/chat/completions')) {
    baseUrl = baseUrl.replace(/\/+$/, '') + '/chat/completions';
  }

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }

  if (Array.isArray(settings.images) && settings.images.length > 0) {
    const userContent = [{ type: 'text', text: userPrompt }];
    for (const img of settings.images) {
      if (img && img.base64 && img.mimeType) {
        const dataUrl = String(img.base64).startsWith('data:')
          ? img.base64
          : `data:${img.mimeType};base64,${img.base64}`;
        userContent.push({
          type: 'image_url',
          image_url: { url: dataUrl }
        });
      }
    }
    messages.push({ role: 'user', content: userContent });
  } else {
    messages.push({ role: 'user', content: userPrompt });
  }

  const resp = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: model,
      messages: messages,
      temperature: temperature,
      max_tokens: maxTokens,
      top_p: Number.isFinite(Number(settings.topP)) ? Number(settings.topP) : undefined,
      frequency_penalty: Number.isFinite(Number(settings.frequencyPenalty)) ? Number(settings.frequencyPenalty) : undefined,
      presence_penalty: Number.isFinite(Number(settings.presencePenalty)) ? Number(settings.presencePenalty) : undefined
    }),
    ...requestOptions
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Erro API ${provider} (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || '';
}

module.exports = {
  executarChamadaIa
};
