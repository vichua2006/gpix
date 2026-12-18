const { ipcRenderer } = require('electron');
const React = require('react');
const ReactDOMClient = require('react-dom/client');
const ReactDOMLegacy = require('react-dom');
const { DEFAULT_PROVIDER, providers } = require('../providers');
const { useEffect, useState } = React;

function SettingsApp() {
  const [configuration, setConfiguration] = useState({ provider: DEFAULT_PROVIDER, source: null });
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [showApiKey, setShowApiKey] = useState(false);
  const { provider, source } = configuration;
  const { name, model } = providers[provider];

  useEffect(() => {
    ipcRenderer.invoke('settings-get-provider')
      .then(setConfiguration)
      .catch(error => setStatus(error.message))
      .finally(() => setLoading(false));
  }, []);

  async function runAction(action) {
    setLoading(true);
    setStatus('');
    try {
      await action();
    } catch (error) {
      setStatus(error.message.replace(/^Error invoking remote method '[^']+': Error: /, ''));
    } finally {
      setLoading(false);
    }
  }

  const handleProviderChange = event => {
    const nextProvider = event.target.value;
    return runAction(async () => {
      setConfiguration(await ipcRenderer.invoke('settings-set-provider', nextProvider));
      setApiKey('');
      setShowApiKey(false);
    });
  };

  const handleSave = () => runAction(async () => {
    const source = await ipcRenderer.invoke('settings-save-key', provider, apiKey);
    setConfiguration({ provider, source });
    setApiKey('');
    setShowApiKey(false);
    setStatus('API key saved.');
  });

  const handleClear = () => runAction(async () => {
    const source = await ipcRenderer.invoke('settings-clear-key', provider);
    setConfiguration({ provider, source });
    setApiKey('');
    setShowApiKey(false);
    setStatus('Saved API key removed.');
  });

  const handleTest = () => runAction(async () => {
    setStatus('Testing connection…');
    await ipcRenderer.invoke('settings-test-key', provider, apiKey);
    setStatus(`${name} key can access ${model}.`);
  });

  const handleQuit = () => ipcRenderer.send('settings-quit-app');

  // Eye icon SVGs
  const EyeIcon = React.createElement('svg', {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round'
  },
    React.createElement('path', { d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }),
    React.createElement('circle', { cx: 12, cy: 12, r: 3 })
  );

  const EyeOffIcon = React.createElement('svg', {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round'
  },
    React.createElement('path', { d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24' }),
    React.createElement('line', { x1: 1, y1: 1, x2: 23, y2: 23 })
  );

  return React.createElement(
    'div',
    { className: 'card' },
    React.createElement('h1', { className: 'title' }, 'gpix settings'),
    React.createElement(
      'div',
      { className: 'field' },
      React.createElement('label', { htmlFor: 'provider' }, 'Transcription provider'),
      React.createElement(
        'select',
        { id: 'provider', value: provider, onChange: handleProviderChange, disabled: loading },
        Object.entries(providers).map(([id, { name, model }]) =>
          React.createElement('option', { key: id, value: id }, `${name} · ${model}`)
        )
      )
    ),
    React.createElement(
      'div',
      { className: 'field' },
      React.createElement('label', { htmlFor: 'apiKey' }, `${name} API key`),
      React.createElement(
        'div',
        { className: 'input-wrapper' },
        React.createElement('input', {
          id: 'apiKey',
          type: showApiKey ? 'text' : 'password',
          placeholder: {
            keychain: 'Key saved in system keychain',
            environment: 'Key supplied by environment'
          }[source] || 'Enter your key',
          disabled: loading,
          value: apiKey,
          onChange: event => {
            setApiKey(event.target.value);
            setStatus('');
          },
          autoComplete: 'off'
        }),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'eye-toggle',
            onClick: () => setShowApiKey(!showApiKey),
            title: showApiKey ? 'Hide API key' : 'Show API key',
            disabled: loading || !apiKey
          },
          showApiKey ? EyeOffIcon : EyeIcon
        )
      )
    ),
    React.createElement(
      'div',
      { className: 'shortcut-info' },
      React.createElement('label', null, 'Global shortcut'),
      React.createElement(
        'p',
        { className: 'shortcut-desc' },
        'Press ',
        React.createElement('kbd', null, 'Ctrl'),
        ' + ',
        React.createElement('kbd', null, 'Shift'),
        ' + ',
        React.createElement('kbd', null, 'S'),
        ' anywhere to capture and convert an equation to LaTeX.'
      )
    ),
    React.createElement(
      'div',
      { className: 'actions' },
      React.createElement(
        'button',
        { className: 'primary', onClick: handleSave, disabled: loading || !apiKey.trim() },
        'Save key'
      ),
      React.createElement(
        'button',
        { className: 'success-outline', onClick: handleTest, disabled: loading || (!source && !apiKey.trim()) },
        'Test key'
      ),
      React.createElement(
        'button',
        { className: 'danger-outline', onClick: handleQuit },
        'Quit app'
      ),
      React.createElement(
        'button',
        { className: 'danger-outline', onClick: handleClear, disabled: loading || source !== 'keychain' },
        'Delete key'
      )
    ),
    React.createElement('div', { className: 'status', role: 'status' }, status)
  );
}

const rootElement = document.getElementById('root');
if (ReactDOMClient && ReactDOMClient.createRoot) {
  const root = ReactDOMClient.createRoot(rootElement);
  root.render(React.createElement(SettingsApp));
} else {
  ReactDOMLegacy.render(React.createElement(SettingsApp), rootElement);
}
