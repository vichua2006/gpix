// Load environment variables from .env file
require('dotenv').config();

const { app, BrowserWindow, globalShortcut, ipcMain, Menu, Tray, nativeImage, nativeTheme, dialog } = require('electron');

// Force dark mode regardless of system settings
nativeTheme.themeSource = 'dark';
const path = require('path');
const { captureScreen } = require('./capture');
const { createOverlay, destroyOverlay } = require('./overlay-manager');
const { extractRegion } = require('./region-extractor');
const { convertBufferToPNGBase64 } = require('./image-converter');
const { transcribeImage, testKey } = require('./ocr');
const { getProvider, setProvider } = require('./provider-settings');
const { copyToClipboard } = require('./clipboard-handler');
const { getCredential, setApiKey, deleteApiKey } = require('./secure-store');
const { showToast } = require('./toast-manager');

// Application state
let appState = 'idle';
let screenshotData = null;

// Keep a global reference of main window
let mainWindow = null;
let tray = null;
let isQuitting = false;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 520,
    height: 444,
    resizable: false,
    show: false,
    title: '',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f1115',
      symbolColor: '#e6e9ef',
      height: 36
    },
    icon: path.join(__dirname, '../../build/icon.png'),
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/settings.html'));

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (!app.isPackaged) {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  });
}

function openMainWindow() {
  if (!mainWindow) {
    createMainWindow();
    return;
  }

  mainWindow.show();
  mainWindow.focus();
}

function getTrayImage() {
  const fallbackDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';
  const trayIconPath = path.join(__dirname, '../../build/icon.png');
  const imageFromPath = nativeImage.createFromPath(trayIconPath);

  if (!imageFromPath.isEmpty()) {
    return imageFromPath;
  }

  return nativeImage.createFromDataURL(fallbackDataUrl);
}

function createTray() {
  if (tray) {
    return;
  }

  tray = new Tray(getTrayImage());
  tray.setToolTip('gpix');

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open gpix', click: openMainWindow },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', openMainWindow);
}

function createAppMenu() {
  Menu.setApplicationMenu(null);
}

async function handleScreenshotShortcut() {
  if (appState !== 'idle') {
    console.log('Screenshot already in progress');
    return;
  }

  try {
    appState = 'capturing';
    console.log('Capturing screenshot...');
    
    // Capture screen once
    screenshotData = await captureScreen();
    console.log(`Screenshot captured: ${screenshotData.width}x${screenshotData.height}, scale: ${screenshotData.scaleFactor}`);
    
    // Create and show overlay
    appState = 'selecting';
    await createOverlay(screenshotData);
    
  } catch (error) {
    console.error('Screenshot capture failed:', error);
    appState = 'idle';
    screenshotData = null;
    if (error.code === 'SCREEN_RECORDING_PERMISSION') {
      await dialog.showMessageBox({
        type: 'warning',
        message: 'Screen Recording permission required',
        detail: error.message
      });
    }
  }
}

// IPC Handlers
ipcMain.on('selection-complete', async (event, rect) => {
  console.log('Selection complete:', rect);
  
  // Prevent multiple simultaneous processing requests
  if (appState === 'processing') {
    console.log('Already processing a request, ignoring');
    return;
  }
  
  // Store screenshot data before cleanup
  const screenshotBuffer = screenshotData.buffer;
  const screenshotWidth = screenshotData.width;
  const screenshotHeight = screenshotData.height;
  
  // Destroy overlay immediately after selection (before API call)
  destroyOverlay();
  appState = 'processing';
  const provider = getProvider();
  
  try {
    // Extract region from original buffer
    console.log('Extracting region...');
    const croppedImage = extractRegion(
      screenshotBuffer,
      screenshotWidth,
      screenshotHeight,
      rect
    );
    
    console.log(`Extracted region: ${rect.width}x${rect.height}`);
    
    // Convert RGBA buffer to PNG base64
    console.log('Converting image to PNG...');
    const base64Image = await convertBufferToPNGBase64(
      croppedImage,
      rect.width,
      rect.height
    );
    
    const latex = await transcribeImage(provider, base64Image);

    // Copy to clipboard
    const clipboardSuccess = copyToClipboard(latex);
    if (clipboardSuccess) {
      showToast('LaTeX copied to clipboard', 'success');
    } else {
      console.warn('Warning: Failed to copy LaTeX to clipboard, but LaTeX was extracted successfully');
      showToast('Failed to copy to clipboard', 'error');
    }
    
    console.log('Process completed successfully');
    
  } catch (error) {
    console.error('Error during processing:', error.message);
    showToast('Processing failed', 'error');
  } finally {
    // Final cleanup
    screenshotData = null;
    appState = 'idle';
  }
});

ipcMain.on('selection-cancelled', () => {
  console.log('Selection cancelled by user');
  
  // Complete cleanup
  destroyOverlay();
  screenshotData = null;
  appState = 'idle';
});

ipcMain.handle('get-scale-factor', () => {
  const { screen } = require('electron');
  return screen.getPrimaryDisplay().scaleFactor;
});

ipcMain.handle('settings-get-provider', async () => {
  const provider = getProvider();
  const { source } = await getCredential(provider);
  return { provider, source };
});

ipcMain.handle('settings-set-provider', async (event, provider) => {
  const { source } = await getCredential(provider);
  setProvider(provider);
  return { provider, source };
});

ipcMain.handle('settings-save-key', async (event, provider, apiKey) => {
  await setApiKey(provider, apiKey);
  return 'keychain';
});

ipcMain.handle('settings-clear-key', async (event, provider) => {
  await deleteApiKey(provider);
  return (await getCredential(provider)).source;
});

ipcMain.handle('settings-test-key', (event, provider, apiKey) => testKey(provider, apiKey));

ipcMain.on('settings-quit-app', () => {
  isQuitting = true;
  if (tray) {
    tray.destroy();
    tray = null;
  }
  app.quit();
});

app.whenReady().then(async () => {
  createMainWindow();
  createTray();
  createAppMenu();
  
  // Register global shortcut (Ctrl+Shift+S)
  const shortcutRegistered = globalShortcut.register('CommandOrControl+Shift+S', handleScreenshotShortcut);
  
  if (shortcutRegistered) {
    console.log('Global shortcut registered: Ctrl+Shift+S');
  } else {
    // Note: register() can return false even when shortcut works, so we don't treat this as an error
    console.log('Global shortcut registration (Ctrl+Shift+S) - may still be active');
  }
  
  console.log('gpix ready - Press Ctrl+Shift+S to capture screenshot');
});

app.on('window-all-closed', () => {
  // Don't quit - we want to keep global shortcut active
  // User must explicitly quit from tray or task manager
});

app.on('before-quit', () => {
  isQuitting = true;
  if (tray) {
    tray.destroy();
    tray = null;
  }
});

app.on('will-quit', () => {
  // Unregister all shortcuts
  globalShortcut.unregisterAll();
});

app.on('activate', () => {
  // On macOS, recreate hidden window if closed
  if (!mainWindow) {
    createMainWindow();
  } else {
    openMainWindow();
  }
});

