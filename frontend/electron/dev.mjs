import { spawn } from 'child_process';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const vitePort = process.env.VITE_PORT || '5173';
const devUrl = `http://localhost:${vitePort}`;

const isUp = (url) =>
  new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });

const isCravitiV3Vite = (url) =>
  new Promise((resolve) => {
    const req = http.get(`${url}/src/apps/restaurant/context/AuthContext.jsx`, (res) => {
      const ct = String(res.headers['content-type'] || '').toLowerCase();
      res.resume();
      resolve(res.statusCode === 200 && ct.includes('javascript'));
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });

const waitForUrl = async (url, timeoutMs = 30000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isCravitiV3Vite(url)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
};

const run = async () => {
  let viteProc = null;
  let activePort = Number(vitePort) || 5173;
  let targetDevUrl = `http://localhost:${activePort}`;

  if (!(await isCravitiV3Vite(targetDevUrl))) {
    while (await isUp(`http://localhost:${activePort}`)) {
      console.warn(`[Craviti Dev] Port ${activePort} is occupied by another app; trying next port...`);
      activePort += 1;
    }
    targetDevUrl = `http://localhost:${activePort}`;
    viteProc = spawn('npx', ['vite', '--port', String(activePort), '--strictPort'], {
      cwd: frontendDir,
      stdio: 'inherit',
      shell: true,
    });
    await waitForUrl(targetDevUrl);
  }

  const electronEnv = {
    ...process.env,
    ELECTRON_START_URL: targetDevUrl,
  };
  delete electronEnv.ELECTRON_RUN_AS_NODE;

  const electronProc = spawn('npx', ['electron', '.'], {
    cwd: frontendDir,
    stdio: 'inherit',
    shell: true,
    env: electronEnv,
  });

  const cleanup = () => {
    if (viteProc && !viteProc.killed) {
      viteProc.kill();
    }
  };

  electronProc.on('close', (code) => {
    cleanup();
    process.exit(code ?? 0);
  });

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
