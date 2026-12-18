const DEFAULT_PROVIDER = 'gemini';

const providers = {
  gemini: { name: 'Gemini', model: 'gemini-2.5-flash-lite' },
  openai: { name: 'OpenAI', model: 'gpt-5.4-mini' }
};

function getProviderInfo(provider) {
  if (!Object.hasOwn(providers, provider)) {
    throw new Error('Unknown transcription provider');
  }
  return providers[provider];
}

module.exports = { DEFAULT_PROVIDER, providers, getProviderInfo };
