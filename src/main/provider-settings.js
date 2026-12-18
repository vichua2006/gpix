const { app } = require('electron');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const path = require('node:path');
const { DEFAULT_PROVIDER, getProviderInfo } = require('../providers');

let selectedProvider;

function settingsPath() {
  return path.join(app.getPath('userData'), 'transcription-provider.json');
}

function getProvider() {
  if (selectedProvider) return selectedProvider;

  try {
    const { provider } = JSON.parse(readFileSync(settingsPath(), 'utf8'));
    getProviderInfo(provider);
    selectedProvider = provider;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn('Could not read the transcription provider preference. Using Gemini.');
    }
    selectedProvider = DEFAULT_PROVIDER;
  }
  return selectedProvider;
}

function setProvider(provider) {
  getProviderInfo(provider);
  const filename = settingsPath();
  const temporary = `${filename}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify({ provider }), { mode: 0o600 });
  renameSync(temporary, filename);
  selectedProvider = provider;
}

module.exports = { getProvider, setProvider };
