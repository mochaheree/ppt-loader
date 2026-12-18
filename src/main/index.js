import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, clipboard } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Store from 'electron-store';
import { convertPresentation, isPowerPointAvailable, isPdf, CACHE_ROOT } from './converter.js';
import * as spout from './spout.js';
import * as offscreen from './offscreenRenderer.js';
import * as engine from './slideEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const store = new Store();

let mainWindow;
let currentDeck = null; // { filePath, fileHash, slideCount, slides }

function getSettings() {
  return store.get('deckSettings', {
    engine: 'libreoffice',
    scaleMode: 'fit',
    autopilot: 'off',
    duration: 5,
    fade: true,
    fadeDurationMs: 400,
    loop: true,
    spoutSenderName: 'CUEVO PPT Loader',
  });
}

// Kept in step with the header height in App.jsx.
const TITLEBAR_HEIGHT = 48;
const DEV_URL = 'http://localhost:5175';
const isDev = !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    // Matches --background, so the window does not flash pale before the
    // renderer paints.
    backgroundColor: '#0a0a0a',
    title: 'CUEVO PPT Loader',
    icon: path.join(__dirname, '..', '..', 'icon', 'app-icon.png'),
    autoHideMenuBar: true,
    // VS Code-style title bar, as in BeatSync: the system bar is hidden and the
    // app's own header takes its place, while the window controls stay NATIVE
    // via the overlay so Windows 11 Snap Layouts keep working.
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin'
      ? { trafficLightPosition: { x: 16, y: 16 } }
      : {
          titleBarOverlay: {
            color: '#0a0a0a', // --background
            symbolColor: '#a1a1a1', // --muted-foreground
            height: TITLEBAR_HEIGHT,
          },
        }),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Donate/contact links must open in the system browser, not a second app
  // window, which is Electron's default for target="_blank".
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev) {
    mainWindow.loadURL(DEV_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }
}

// The renderer is served over http://localhost, and Chromium blocks file://
// resources from an http origin, so cached slides are served over a custom
// scheme instead.
protocol.registerSchemesAsPrivileged([
  { scheme: 'slide', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function registerSlideProtocol() {
  protocol.handle('slide', (request) => {
    const url = new URL(request.url);
    const hash = url.hostname;
    // basename() strips any traversal segments before they reach the filesystem
    const name = path.basename(decodeURIComponent(url.pathname));
    if (!/^[0-9a-f]+$/.test(hash)) return new Response('bad request', { status: 400 });
    return net.fetch(pathToFileURL(path.join(CACHE_ROOT, hash, name)).toString());
  });
}

function toSlideUrl(fileHash, pngPath) {
  return `slide://${fileHash}/${path.basename(pngPath)}`;
}

function serializeDeck() {
  if (!currentDeck) return null;
  const { currentIndex, autopilot, duration, loop } = engine.getState();
  return {
    filePath: currentDeck.filePath,
    fileHash: currentDeck.fileHash,
    slideCount: currentDeck.slideCount,
    currentIndex,
    autopilot,
    duration,
    loop,
    slides: currentDeck.slides.map((s) => ({
      ...s,
      url: toSlideUrl(currentDeck.fileHash, s.pngPath),
    })),
  };
}

async function pushCurrentSlide() {
  if (!currentDeck || !offscreen.isRunning()) return;
  const { scaleMode, fade, fadeDurationMs } = getSettings();
  const slide = currentDeck.slides[engine.getState().currentIndex];
  await offscreen.showSlide(
    toSlideUrl(currentDeck.fileHash, slide.pngPath),
    scaleMode,
    fade ? fadeDurationMs : 0,
  );
}

// Autopilot advances slides from the engine's own timer, so the renderer is
// notified here rather than only in response to an IPC call.
async function handleSlideChange() {
  await pushCurrentSlide();
  mainWindow?.webContents.send('deck:updated', serializeDeck());
}

async function loadPresentation(filePath) {
  mainWindow.webContents.send('convert:progress', { stage: 'starting' });
  const manifest = await convertPresentation(filePath, {
    engine: getSettings().engine,
    onProgress: (p) => mainWindow.webContents.send('convert:progress', p),
  });
  currentDeck = manifest;
  engine.reset(); // pushes slide 1 through onChange
  mainWindow.webContents.send('convert:complete', serializeDeck());
  return serializeDeck();
}

ipcMain.handle('file:load', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Load presentation',
    filters: [
      { name: 'Presentations', extensions: ['pptx', 'ppt', 'pdf'] },
      { name: 'PowerPoint', extensions: ['pptx', 'ppt'] },
      { name: 'PDF', extensions: ['pdf'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  rememberRecent(filePath);
  return loadPresentation(filePath);
});

// Most recent last, capped at 10. Re-opening a file moves it to the end, so the
// list the renderer shows (reversed) always leads with what was used last.
function rememberRecent(filePath) {
  const recent = store.get('recentFiles', []).filter((p) => p !== filePath);
  recent.push(filePath);
  store.set('recentFiles', recent.slice(-10));
}

ipcMain.handle('file:getRecent', () => store.get('recentFiles', []));

// Used by the recent list and by drag-and-drop, so the extension is checked
// here rather than trusting the renderer.
ipcMain.handle('file:open', async (_event, filePath) => {
  if (!/\.(pptx?|pdf)$/i.test(String(filePath))) {
    throw new Error('Only .pptx, .ppt and .pdf files can be loaded.');
  }
  const deck = await loadPresentation(filePath);
  rememberRecent(filePath);
  return deck;
});

ipcMain.handle('engine:list', async () => ({
  current: getSettings().engine,
  powerPointAvailable: await isPowerPointAvailable(),
}));

// Reloads with the new engine so the change is visible immediately rather
// than waiting for the next file open.
ipcMain.handle('engine:set', async (_event, engineName) => {
  store.set('deckSettings', { ...getSettings(), engine: engineName });
  if (currentDeck && !isPdf(currentDeck.filePath)) await loadPresentation(currentDeck.filePath);
  return { engine: engineName };
});

// The engine's onChange pushes the new slide to the offscreen renderer, so
// these handlers only need to return the resulting state.
ipcMain.handle('playback:next', () => {
  if (!currentDeck) return null;
  engine.next();
  return serializeDeck();
});

ipcMain.handle('playback:prev', () => {
  if (!currentDeck) return null;
  engine.prev();
  return serializeDeck();
});

ipcMain.handle('playback:playAt', (_event, index) => {
  if (!currentDeck) return null;
  engine.playAt(index);
  return serializeDeck();
});

ipcMain.handle('autopilot:set', (_event, mode) => {
  engine.setAutopilot(mode);
  return serializeDeck();
});

ipcMain.handle('duration:set', (_event, seconds) => {
  store.set('deckSettings', { ...getSettings(), duration: seconds });
  engine.setDuration(seconds);
  return serializeDeck();
});

ipcMain.handle('loop:set', (_event, enabled) => {
  store.set('deckSettings', { ...getSettings(), loop: enabled });
  engine.setLoop(enabled);
  return serializeDeck();
});

ipcMain.handle('fade:set', (_event, enabled, ms) => {
  const next = { ...getSettings(), fade: enabled };
  if (typeof ms === 'number') next.fadeDurationMs = ms;
  store.set('deckSettings', next);
  return { fade: next.fade, fadeDurationMs: next.fadeDurationMs };
});

ipcMain.handle('scale:set', async (_event, scaleMode) => {
  store.set('deckSettings', { ...getSettings(), scaleMode });
  await offscreen.setScaleMode(scaleMode);
  return scaleMode;
});

ipcMain.handle('spout:start', async () => {
  const { spoutSenderName } = getSettings();
  spout.start(spoutSenderName);
  await offscreen.init();
  await pushCurrentSlide();
  return spout.status();
});

ipcMain.handle('spout:stop', () => {
  offscreen.destroy();
  spout.stop();
  return spout.status();
});

ipcMain.handle('spout:status', () => spout.status());

ipcMain.handle('settings:save', (_event, settings) => {
  store.set('deckSettings', settings);
  return true;
});

ipcMain.handle('settings:load', () => getSettings());

ipcMain.handle('system:copyText', (_event, text) => {
  clipboard.writeText(String(text));
  return { ok: true };
});

app.on('ready', () => {
  registerSlideProtocol();
  engine.init({
    getDeck: () => currentDeck,
    onChange: handleSlideChange,
    settings: getSettings(),
  });
  createWindow();
});

app.on('before-quit', () => {
  engine.stop();
  offscreen.destroy();
  spout.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
