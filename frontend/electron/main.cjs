const { app, BrowserWindow, Menu, shell, ipcMain, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { startStaticServer } = require('./staticServer.cjs');
const sqliteClient = require('./db/sqliteClient.cjs');
const { syncImageCache } = require('./db/imageCache.cjs');

function writeSessionTrace(stage, details = {}) {
  try {
    const line = `[${new Date().toISOString()}] [SESSION_TRACE] ${stage} ${JSON.stringify(details)}\n`;
    console.info(line.trim());
    const userDataDir = app.getPath('userData');
    if (userDataDir) {
      fs.mkdirSync(userDataDir, { recursive: true });
      fs.appendFileSync(path.join(userDataDir, 'session-trace.log'), line, 'utf8');
    }
  } catch {
    // non-fatal trace error
  }
}

let mainWindow = null;
let staticServerHandle = null;
let offlineImagesDir = null;

const ICON_PATH = path.join(
  __dirname,
  'assets',
  process.platform === 'win32' ? 'icon.ico' : 'icon.png'
);

// Single-instance lock prevents duplicate POS desktop windows
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// Local SQLite & offline foundation IPC handlers (preparation only; backend remains active source of truth)
ipcMain.handle('desktop:ping', () => ({ ok: true, packaged: app.isPackaged }));
ipcMain.handle('db:status', () => sqliteClient.getStatus());
ipcMain.handle('db:query', (_event, { table, filters, options } = {}) =>
  sqliteClient.queryAll(table, filters, options)
);
ipcMain.handle('db:get', (_event, { table, id, idColumn } = {}) =>
  sqliteClient.queryGet(table, id, idColumn)
);
ipcMain.handle('db:insert', (_event, { table, record } = {}) =>
  sqliteClient.insertRecord(table, record)
);
ipcMain.handle('db:update', (_event, { table, id, patch, idColumn } = {}) =>
  sqliteClient.updateRecord(table, id, patch, idColumn)
);
ipcMain.handle('db:delete', (_event, { table, id, idColumn } = {}) =>
  sqliteClient.deleteRecord(table, id, idColumn)
);
ipcMain.handle('db:cacheMenu', (_event, data = {}) => sqliteClient.cacheMenu(data));
ipcMain.handle('db:getCachedMenu', (_event, filters = {}) => sqliteClient.getCachedMenu(filters));
ipcMain.handle('db:createOfflineOrder', (_event, data = {}) =>
  sqliteClient.createOfflineOrder(data)
);
ipcMain.handle('db:getOfflineLiveOrders', (_event, filters = {}) =>
  sqliteClient.getOfflineLiveOrders(filters)
);
ipcMain.handle('db:getOfflineHistoricalOrders', (_event, filters = {}) =>
  sqliteClient.getOfflineHistoricalOrders(filters)
);
ipcMain.handle('db:updateOfflineOrderStatus', (_event, data = {}) =>
  sqliteClient.updateOfflineOrderStatus(data)
);
ipcMain.handle('db:completeOfflineOrderPayment', (_event, data = {}) =>
  sqliteClient.completeOfflineOrderPayment(data)
);
ipcMain.handle('db:getOfflineReceipt', (_event, data = {}) =>
  sqliteClient.getOfflineReceipt(data)
);
ipcMain.handle('db:generateOfflineKitchenSlip', (_event, data = {}) =>
  sqliteClient.generateOfflineKitchenSlip(data)
);
ipcMain.handle('db:getOfflineTables', (_event, filters = {}) =>
  sqliteClient.getOfflineTables(filters)
);
ipcMain.handle('db:updateOfflineTableStatus', (_event, data = {}) =>
  sqliteClient.updateOfflineTableStatus(data)
);
ipcMain.handle('syncQueue:enqueue', (_event, item = {}) => sqliteClient.enqueueSync(item));
ipcMain.handle('syncQueue:list', (_event, status = null) => sqliteClient.listSyncQueue(status));
ipcMain.handle('syncQueue:listSyncable', () => sqliteClient.listSyncableQueue());
ipcMain.handle('syncQueue:update', (_event, { uuid, patch } = {}) =>
  sqliteClient.updateSyncItem(uuid, patch)
);
ipcMain.handle('syncQueue:archive', (_event, { uuid, localOrderId } = {}) =>
  sqliteClient.archiveSyncItem(uuid, localOrderId)
);
ipcMain.handle('sync:saveIdMapping', (_event, data = {}) => sqliteClient.saveIdMapping(data));
ipcMain.handle('sync:getIdMapping', (_event, localId) => sqliteClient.getIdMapping(localId));
ipcMain.handle('sync:getAllIdMappings', () => sqliteClient.getAllIdMappings());
ipcMain.handle('network:status', () => ({
  online: typeof net?.isOnline === 'function' ? net.isOnline() : true,
}));
ipcMain.handle('bootstrap:getState', () => ({
  ...sqliteClient.getBootstrapState(),
  imageBaseUrl: staticServerHandle?.imageBaseUrl || '',
}));
ipcMain.handle('bootstrap:saveBundle', (_event, bundle = {}) => {
  const setupState = sqliteClient.saveBootstrapBundle(bundle);
  return {
    setupState,
    ...sqliteClient.getBootstrapState(),
    imageBaseUrl: staticServerHandle?.imageBaseUrl || '',
  };
});
ipcMain.handle('bootstrap:cacheImages', async (_event, urls = []) => {
  if (!offlineImagesDir) {
    offlineImagesDir = path.join(app.getPath('userData'), 'offline-images');
  }
  const result = await syncImageCache({
    urls,
    imagesDir: offlineImagesDir,
    dbClient: sqliteClient,
  });
  return {
    ...result,
    imageBaseUrl: staticServerHandle?.imageBaseUrl || '',
  };
});
ipcMain.handle('bootstrap:clearAuth', () => {
  writeSessionTrace('IPC bootstrap:clearAuth CALLED');
  return sqliteClient.clearAuthSessionCache();
});
ipcMain.handle('auth:saveSession', (_event, data = {}) => {
  writeSessionTrace('IPC RECEIVED auth:saveSession', {
    hasUser: Boolean(data?.user),
    hasRestaurant: Boolean(data?.restaurant),
    tokenLen: data?.token ? String(data.token).length : 0,
  });
  const res = sqliteClient.saveAuthSession(data);
  writeSessionTrace('COMMIT SUCCESS / READ BACK auth_session', {
    saved: Boolean(res?.saved),
    found: Boolean(res?.found),
    tokenLength: Number(res?.tokenLength || 0),
    expiresAt: res?.expiresAt || null,
  });
  writeSessionTrace('RETURN SUCCESS auth:saveSession');
  return res;
});
ipcMain.handle('auth:getSession', () => {
  const session = sqliteClient.getAuthSession();
  writeSessionTrace('IPC auth:getSession RETURNED', {
    found: Boolean(session),
    hasUser: Boolean(session?.user),
    hasRestaurant: Boolean(session?.restaurant),
    tokenLen: session?.token ? String(session.token).length : 0,
    expiresAt: session?.expiresAt || null,
    safeStorageAvailable: Boolean(require('electron').safeStorage?.isEncryptionAvailable?.()),
  });
  return session;
});
ipcMain.handle('auth:clearSession', () => {
  writeSessionTrace('IPC auth:clearSession CALLED');
  return sqliteClient.clearAuthSessionCache();
});
ipcMain.handle('db:cacheServerOrders', (_event, data = {}) => sqliteClient.cacheServerOrders(data));
ipcMain.handle('db:getOfflineDashboard', (_event, filters = {}) =>
  sqliteClient.getOfflineDashboard(filters)
);
ipcMain.handle('db:getOfflineAnalytics', (_event, filters = {}) =>
  sqliteClient.getOfflineAnalytics(filters)
);

async function resolveAppUrl() {
  if (!offlineImagesDir) {
    offlineImagesDir = path.join(app.getPath('userData'), 'offline-images');
  }
  if (!app.isPackaged && process.env.ELECTRON_START_URL) {
    staticServerHandle = await startStaticServer(null, { offlineImagesDir });
    return process.env.ELECTRON_START_URL;
  }
  const distDir = path.join(__dirname, '..', 'dist');
  const indexPath = path.join(distDir, 'index.html');
  staticServerHandle = await startStaticServer(distDir, { offlineImagesDir });
  writeSessionTrace('resolveAppUrl', {
    packaged: app.isPackaged,
    distDir,
    indexPath,
    targetUrl: staticServerHandle.url,
    appPath: app.getAppPath(),
  });
  return staticServerHandle.url;
}

async function createMainWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    title: 'Craviti POS',
    icon: ICON_PATH,
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    center: true,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#F8FAFC',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault();
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.on('console-message', (_event, _level, message) => {
    if (typeof message === 'string' && message.includes('[SESSION_TRACE]')) {
      writeSessionTrace('RENDERER', { message });
    }
  });

  // Allow PDF blob previews (receipts, 80mm kitchen slips) and Razorpay Checkout popups;
  // route unrelated external links to OS browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const isInternalOrCheckout =
      url.startsWith('blob:') ||
      url === 'about:blank' ||
      url.startsWith('https://checkout.razorpay.com') ||
      url.startsWith('https://api.razorpay.com') ||
      url.startsWith('http://localhost:') ||
      url.startsWith('http://127.0.0.1:');

    if (isInternalOrCheckout) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          title: 'Craviti POS',
          icon: ICON_PATH,
          autoHideMenuBar: true,
          width: 900,
          height: 700,
        },
      };
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const targetUrl = await resolveAppUrl();
  await mainWindow.loadURL(targetUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'craviti-offline.db');
  writeSessionTrace('App startup', {
    packaged: app.isPackaged,
    userData: app.getPath('userData'),
    dbPath,
  });
  try {
    sqliteClient.initDatabase(dbPath);
    console.info('[DesktopDebug] SQLite Open', { dbPath });
  } catch (err) {
    console.error('[Craviti Desktop] SQLite initialization warning:', err.message);
    writeSessionTrace('SQLite Open FAILED', { error: err.message });
  }
  return createMainWindow();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  sqliteClient.closeDatabase();
  if (staticServerHandle?.server) {
    staticServerHandle.server.close();
    staticServerHandle = null;
  }
});
