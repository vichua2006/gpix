const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { transcribeWithOpenAI, testOpenAIKey } = require('../src/main/openai-client');
const { transcribeWithGemini } = require('../src/main/gemini-client');

function loadModule(name, stubs) {
  const module = { exports: {} };
  const filename = path.resolve(__dirname, '../src/main', name);
  vm.runInNewContext(readFileSync(filename, 'utf8'), {
    module,
    process: { pid: process.pid, env: { OPENAI_API_KEY: 'development-key' } },
    console,
    require: id => Object.hasOwn(stubs, id) ? stubs[id] : require(id)
  }, { filename });
  return module.exports;
}

test('OpenAI sends the crop to Responses and extracts the assistant text', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    status: 'completed',
    output: [
      { type: 'reasoning' },
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: '```latex\n$$ x^2 $$\n```' }]
      }
    ]
  }));

  assert.equal(await transcribeWithOpenAI('dGVzdA==', 'openai-test-key'), '$$ x^2 $$');
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(request.headers.Authorization, 'Bearer openai-test-key');
  const payload = JSON.parse(request.body);
  assert.equal(payload.model, 'gpt-5.4-mini');
  assert.equal(payload.store, false);
  assert.deepEqual(payload.input[0].content[0], {
    type: 'input_image',
    image_url: 'data:image/png;base64,dGVzdA==',
    detail: 'high'
  });
});

test('OpenAI tests model access and reports quota errors without echoing keys', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'gpt-5.4-mini' }));
  await testOpenAIKey('openai-test-key');
  assert.equal(fetch.mock.calls[0].arguments[0], 'https://api.openai.com/v1/models/gpt-5.4-mini');
  assert.equal(fetch.mock.calls[0].arguments[1].body, undefined);
  fetch.mock.mockImplementation(async () => Response.json({
    error: { message: 'This response should never display openai-test-key' }
  }, { status: 429 }));
  await assert.rejects(transcribeWithOpenAI('dGVzdA==', 'openai-test-key'), {
    message: 'OpenAI rate limit or API quota exceeded'
  });
});

test('Gemini keeps its model, image request and LaTeX output format', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    candidates: [{ content: { parts: [{ text: '$$ x^2 $$' }] } }]
  }));
  assert.equal(await transcribeWithGemini('dGVzdA==', 'gemini-test-key'), '$$ x^2 $$');
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(url.origin, 'https://generativelanguage.googleapis.com');
  assert.equal(url.pathname, '/v1/models/gemini-2.5-flash-lite:generateContent');
  assert.equal(url.searchParams.get('key'), 'gemini-test-key');
  assert.equal(JSON.parse(request.body).contents[0].parts[1].inline_data.data, 'dGVzdA==');
});

test('transcription uses only the selected provider and its key', async () => {
  const ocr = loadModule('ocr.js', {
    '../providers': require('../src/providers'),
    './secure-store': { getCredential: async provider => ({ apiKey: `${provider}-test-key` }) },
    './gemini-client': {
      transcribeWithGemini: async () => assert.fail('Unexpected Gemini request')
    },
    './openai-client': {
      transcribeWithOpenAI: async (image, key) => {
        assert.equal(image, 'dGVzdA==');
        assert.equal(key, 'openai-test-key');
        return '$$ x^2 $$';
      }
    }
  });
  assert.equal(await ocr.transcribeImage('openai', 'dGVzdA=='), '$$ x^2 $$');
  await assert.rejects(ocr.transcribeImage('constructor', 'dGVzdA=='), /Unknown transcription provider/);
});

test('OpenAI has a separate keychain entry and Gemini keeps the existing entry', async () => {
  const entries = new Map([['gpix:gemini-api-key', 'existing-gemini-key']]);
  const store = loadModule('secure-store.js', {
    '../providers': require('../src/providers'),
    electron: { app: { isPackaged: false } },
    keytar: {
      getPassword: (service, account) => entries.get(`${service}:${account}`),
      setPassword: (service, account, key) => entries.set(`${service}:${account}`, key),
      deletePassword: (service, account) => entries.delete(`${service}:${account}`)
    }
  });
  assert.equal((await store.getCredential('gemini')).apiKey, 'existing-gemini-key');
  assert.equal((await store.getCredential('openai')).source, 'environment');
  await store.setApiKey('openai', ' saved-openai-key ');
  assert.equal((await store.getCredential('openai')).apiKey, 'saved-openai-key');
  await store.deleteApiKey('openai');
  assert.equal((await store.getCredential('openai')).apiKey, 'development-key');
  assert.equal((await store.getCredential('gemini')).apiKey, 'existing-gemini-key');
});

test('provider preference defaults to Gemini and persists across restarts', t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'gpix-provider-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const stubs = {
    '../providers': require('../src/providers'),
    electron: { app: { getPath: () => directory } }
  };
  const settings = loadModule('provider-settings.js', stubs);
  assert.equal(settings.getProvider(), 'gemini');
  settings.setProvider('openai');
  assert.equal(loadModule('provider-settings.js', stubs).getProvider(), 'openai');
});
