const { getProviderInfo } = require('../providers');
const { getCredential } = require('./secure-store');
const { transcribeWithGemini, testGeminiKey } = require('./gemini-client');
const { transcribeWithOpenAI, testOpenAIKey } = require('./openai-client');

const clients = {
  gemini: { transcribe: transcribeWithGemini, testKey: testGeminiKey },
  openai: { transcribe: transcribeWithOpenAI, testKey: testOpenAIKey }
};

async function transcribeImage(provider, base64Image) {
  const { name } = getProviderInfo(provider);
  if (!base64Image || typeof base64Image !== 'string') {
    throw new Error('Invalid base64 image data provided');
  }

  const { apiKey } = await getCredential(provider);
  if (!apiKey) throw new Error(`Add a ${name} API key in gpix settings`);
  return clients[provider].transcribe(base64Image, apiKey);
}

async function testKey(provider, enteredKey) {
  getProviderInfo(provider);
  const apiKey = enteredKey?.trim() || (await getCredential(provider)).apiKey;
  if (!apiKey) throw new Error('No API key available to test');
  await clients[provider].testKey(apiKey);
}

module.exports = { transcribeImage, testKey };
