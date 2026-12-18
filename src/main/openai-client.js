const { providers } = require('../providers');
const { PROMPT, formatLaTeX } = require('./transcription');

const API_BASE_URL = 'https://api.openai.com/v1';
const { model } = providers.openai;

async function request(endpoint, apiKey, body) {
  const options = {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(body ? 60000 : 15000)
  };
  if (body) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(API_BASE_URL + endpoint, options);
  if (response.ok) return response;
  if (response.status === 401 || response.status === 403) {
    throw new Error('Invalid or unauthorized OpenAI API key');
  }
  if (response.status === 404) throw new Error(`${model} is unavailable for this key`);
  if (response.status === 429) throw new Error('OpenAI rate limit or API quota exceeded');
  throw new Error(`OpenAI request failed (HTTP ${response.status})`);
}

async function testOpenAIKey(apiKey) {
  const response = await request(`/models/${model}`, apiKey);
  await response.body?.cancel();
}

async function transcribeWithOpenAI(base64Image, apiKey) {
  const response = await request('/responses', apiKey, {
    model,
    instructions: PROMPT,
    input: [{
      role: 'user',
      content: [{
        type: 'input_image',
        image_url: `data:image/png;base64,${base64Image}`,
        detail: 'high'
      }]
    }],
    reasoning: { effort: 'low' },
    max_output_tokens: 2048,
    store: false
  });
  const result = await response.json();
  if (result.status !== 'completed') {
    throw new Error('OpenAI did not complete the transcription');
  }

  const content = (result.output || [])
    .filter(item => item.type === 'message' && item.role === 'assistant')
    .flatMap(item => item.content || []);
  if (content.some(part => part.type === 'refusal')) {
    throw new Error('OpenAI declined to transcribe the image');
  }
  const text = content.filter(part => part.type === 'output_text').map(part => part.text).join('\n');
  return formatLaTeX(text);
}

module.exports = { transcribeWithOpenAI, testOpenAIKey };
