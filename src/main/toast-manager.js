const { BrowserWindow, screen } = require('electron');
const path = require('path');

let toastWindow = null;

const TOAST_WIDTH = 340;
const TOAST_HEIGHT = 100;
const TOAST_DURATION = 2500;
const FADE_OUT_DURATION = 200;

function showToast(message, type = 'success') {
  closeToast();

  const workArea = screen.getPrimaryDisplay().workArea;
  const isMac = process.platform === 'darwin';
  const window = new BrowserWindow({
    width: TOAST_WIDTH,
    height: TOAST_HEIGHT,
    x: workArea.x + Math.round((workArea.width - TOAST_WIDTH) / 2),
    y: workArea.y + workArea.height - TOAST_HEIGHT - 40,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: !isMac,
    type: isMac ? 'panel' : undefined,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    movable: false,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'toast-preload.js')
    }
  });

  toastWindow = window;
  let hideTimeout;
  let destroyTimeout;

  window.setIgnoreMouseEvents(true);
  if (isMac) {
    window.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true
    });
    window.setAlwaysOnTop(true, 'screen-saver');
  }

  window.once('closed', () => {
    clearTimeout(hideTimeout);
    clearTimeout(destroyTimeout);
    if (toastWindow === window) toastWindow = null;
  });

  window.loadFile(path.join(__dirname, '../renderer/toast.html')).then(() => {
    if (toastWindow !== window || window.isDestroyed()) return;

    window.webContents.send('toast-data', { message, type });
    window.showInactive();
    hideTimeout = setTimeout(() => {
      if (window.isDestroyed()) return;
      window.webContents.send('toast-hide');
      destroyTimeout = setTimeout(() => {
        if (!window.isDestroyed()) window.destroy();
      }, FADE_OUT_DURATION);
    }, TOAST_DURATION);
  }).catch(error => {
    if (window.isDestroyed()) return;
    console.error('Failed to load toast:', error);
    window.destroy();
  });
}

function closeToast() {
  if (toastWindow && !toastWindow.isDestroyed()) toastWindow.destroy();
}

module.exports = { showToast, closeToast };
