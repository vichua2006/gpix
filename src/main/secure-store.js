const { app } = require('electron');
const keytar = require('keytar');
const { getProviderInfo } = require('../providers');

const SERVICE_NAME = 'gpix';

function accountName(provider) {
  getProviderInfo(provider);
  return `${provider}-api-key`;
}

async function getCredential(provider) {
  const storedKey = (await keytar.getPassword(SERVICE_NAME, accountName(provider)))?.trim();
  if (storedKey) return { apiKey: storedKey, source: 'keychain' };

  const envKey = process.env[`${provider.toUpperCase()}_API_KEY`]?.trim();
  if (!app.isPackaged && envKey) return { apiKey: envKey, source: 'environment' };

  return { apiKey: null, source: null };
}

async function setApiKey(provider, apiKey) {
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw new Error('API key must be a non-empty string');
  }

  await keytar.setPassword(SERVICE_NAME, accountName(provider), apiKey.trim());
}

async function deleteApiKey(provider) {
  await keytar.deletePassword(SERVICE_NAME, accountName(provider));
}

module.exports = { getCredential, setApiKey, deleteApiKey };
