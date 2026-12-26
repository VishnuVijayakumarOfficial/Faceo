const BYOK_SESSION_KEY = 'fairai_byok_llm_v1';

export const LLM_PROVIDERS = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-2.0-flash',
    placeholder: 'AIzaSy...',
  },
  openai: {
    id: 'openai',
    label: 'ChatGPT (OpenAI)',
    defaultModel: 'gpt-4o-mini',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    placeholder: 'sk-...',
  },
  groq: {
    id: 'groq',
    label: 'Groq (Fastest)',
    defaultModel: 'llama-3.3-70b-versatile',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    placeholder: 'gsk_...',
  },
  custom: {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    defaultModel: '',
    endpoint: '',
    placeholder: 'Enter API key...',
  },
};

export const getByokConfig = () => {
  try {
    const raw = sessionStorage.getItem(BYOK_SESSION_KEY);
    if (!raw) {
      return { provider: 'gemini', apiKey: '', model: '', customEndpoint: '' };
    }
    const parsed = JSON.parse(raw);
    return {
      provider: parsed.provider && LLM_PROVIDERS[parsed.provider] ? parsed.provider : 'gemini',
      apiKey: parsed.apiKey || '',
      model: parsed.model || '',
      customEndpoint: parsed.customEndpoint || '',
    };
  } catch {
    return { provider: 'gemini', apiKey: '', model: '', customEndpoint: '' };
  }
};

export const saveByokConfig = (config) => {
  const clean = {
    provider: config.provider && LLM_PROVIDERS[config.provider] ? config.provider : 'gemini',
    apiKey: (config.apiKey || '').trim(),
    model: (config.model || '').trim(),
    customEndpoint: (config.customEndpoint || '').trim(),
  };
  if (!clean.apiKey) {
    sessionStorage.removeItem(BYOK_SESSION_KEY);
    return { ...clean, apiKey: '' };
  }
  sessionStorage.setItem(BYOK_SESSION_KEY, JSON.stringify(clean));
  return clean;
};

export const clearByokConfig = () => {
  sessionStorage.removeItem(BYOK_SESSION_KEY);
};

export const buildCompactWorkforceContext = (kb, localResult) => {
  const employees = kb?.employees || [];
  const attendance = kb?.attendance || [];
  const tasks = kb?.tasks || [];

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const todayAtt = attendance.filter((a) => a.date === todayStr);
  const presentIds = new Set(todayAtt.map((a) => a.employee_id));

  const freeEmployees = employees.filter((e) => {
    const active = tasks.some(
      (t) => t.employee_id === e.id && (t.status === 'pending' || t.status === 'in_progress')
    );
    return !active;
  });

  const summaryLines = [
    `Date: ${todayStr}`,
    `Total Employees: ${employees.length}`,
    `Checked In Today: ${todayAtt.length} (Present: ${todayAtt.filter((a) => a.status === 'Present').length}, Late: ${todayAtt.filter((a) => a.status === 'Late').length})`,
    `Not Checked In Today: ${employees.filter((e) => !presentIds.has(e.id)).map((e) => e.name).join(', ') || 'None'}`,
    `Free Employees (0 active tasks): ${freeEmployees.map((e) => e.name).join(', ') || 'None'}`,
    `Tasks: ${tasks.length} total (${tasks.filter((t) => t.status === 'pending').length} pending, ${tasks.filter((t) => t.status === 'in_progress').length} in progress, ${tasks.filter((t) => t.status === 'completed').length} completed)`,
    '',
    'Recent Tasks:',
    ...tasks.slice(0, 20).map((t) => {
      const empName = empMap.get(t.employee_id)?.name || 'Employee';
      const comment = t.completion_comment ? ` | Comment: "${t.completion_comment}"` : '';
      return `- [${t.status}] ${t.title} (${empName}, Priority: ${t.priority || 'Medium'})${comment}`;
    }),
  ];

  if (localResult?.answer) {
    summaryLines.push('', 'Baseline Exact Lookup:', localResult.answer.slice(0, 900));
  }

  return summaryLines.join('\n');
};

export const callByokLlm = async ({ config, question, context }) => {
  const providerMeta = LLM_PROVIDERS[config.provider] || LLM_PROVIDERS.gemini;
  const model = (config.model || providerMeta.defaultModel || '').trim();
  const apiKey = (config.apiKey || '').trim();

  if (!apiKey) {
    throw new Error('No API key configured.');
  }

  const systemPrompt =
    'You are FAIR AI Assistant for a workforce attendance and task management platform. ' +
    'Answer concisely, accurately, and naturally using ONLY the provided live company data. ' +
    'Use short bullet points and bold numbers when helpful. Never invent employees or counts.';

  const userPrompt = `Live Workforce Data:\n${context}\n\nManager Question: ${question}`;

  // Google Gemini native REST API
  if (config.provider === 'gemini') {
    const geminiModel = model || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 512,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini API error (${res.status})`);
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini returned an empty response.');
    return text.trim();
  }

  // OpenAI / Groq / Custom OpenAI-compatible API
  const endpoint =
    config.provider === 'custom'
      ? (config.customEndpoint || '').trim()
      : providerMeta.endpoint;

  if (!endpoint) {
    throw new Error('Please enter a valid Custom API endpoint URL.');
  }
  if (!model) {
    throw new Error('Please enter a model name for your custom provider.');
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 512,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `API error (${res.status})`);
  }
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('AI provider returned an empty response.');
  return text.trim();
};
