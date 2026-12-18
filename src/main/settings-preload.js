const { contextBridge, ipcRenderer } = require('electron');
const path = require('path');
const { createRequire } = require('module');

const appRoot = path.resolve(__dirname, '..', '..');
const appRequire = createRequire(path.join(appRoot, 'package.json'));

let React;
let ReactDOMClient;
let ReactDOMLegacy;

try {
  React = appRequire('react');
  ReactDOMClient = appRequire('react-dom/client');
  ReactDOMLegacy = appRequire('react-dom');
} catch (error) {
  React = require('react');
  ReactDOMClient = require('react-dom/client');
  ReactDOMLegacy = require('react-dom');
}

contextBridge.exposeInMainWorld('settingsAPI', {
  getProvider: () => ipcRenderer.invoke('settings-get-provider'),
  setProvider: provider => ipcRenderer.invoke('settings-set-provider', provider),
  saveApiKey: (provider, apiKey) => ipcRenderer.invoke('settings-save-key', provider, apiKey),
  clearApiKey: provider => ipcRenderer.invoke('settings-clear-key', provider),
  testApiKey: (provider, apiKey) => ipcRenderer.invoke('settings-test-key', provider, apiKey),
  quitApp: () => ipcRenderer.send('settings-quit-app')
});

contextBridge.exposeInMainWorld('settingsReact', {
  React,
  ReactDOMClient,
  ReactDOMLegacy
});
