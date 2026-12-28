const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const MAX_TEXTURE_DATA_URL_LEN = 36 * 1024 * 1024;
const ALLOWED_MIME_EXT = {
  png: '.png',
  jpg: '.jpg',
  jpeg: '.jpg',
  webp: '.webp',
};

function sanitizeTextureFilename(rawName, fallbackExt) {
  const base = path.basename(String(rawName || 'texture'));
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  const ext = path.extname(cleaned).toLowerCase();
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp') {
    return cleaned || `texture${ext}`;
  }
  const stem = cleaned.replace(/\.+$/, '') || 'texture';
  return `${stem}${fallbackExt}`;
}

ipcMain.handle('save-texture-asset', async (_event, payload) => {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid texture payload.');
  }
  const { filename, dataUrl } = payload;
  if (typeof filename !== 'string' || typeof dataUrl !== 'string') {
    throw new Error('Invalid texture filename or data.');
  }
  if (dataUrl.length > MAX_TEXTURE_DATA_URL_LEN) {
    throw new Error('Texture image exceeds maximum allowed size.');
  }
  const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Only PNG, JPEG, and WEBP image data URLs are supported.');
  }
  const fallbackExt = ALLOWED_MIME_EXT[match[1]] || '.png';
  const safeName = sanitizeTextureFilename(filename, fallbackExt);
  const assetsDir = path.resolve(
    app.isPackaged ? path.dirname(process.execPath) : process.cwd(),
    'assets'
  );
  const targetPath = path.resolve(assetsDir, safeName);
  if (!targetPath.startsWith(assetsDir + path.sep)) {
    throw new Error('Invalid texture destination path.');
  }

  const buffer = Buffer.from(match[2], 'base64');
  await fs.promises.mkdir(assetsDir, { recursive: true });
  await fs.promises.writeFile(targetPath, buffer);
  return {
    savedPath: path.join('assets', safeName),
  };
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'Blockstorm Studio',
    backgroundColor: '#121418',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'src', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
