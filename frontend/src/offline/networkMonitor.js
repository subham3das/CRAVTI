import env from '../config/env.js';

/**
 * Global network state monitor (Online / Offline detection).
 * Passive observer only: never modifies UI or interrupts existing requests.
 */
class NetworkMonitor {
  constructor() {
    const initialOnline =
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;

    this._state = {
      online: initialOnline,
      status: initialOnline ? 'online' : 'offline',
      lastChangedAt: new Date().toISOString(),
    };
    this._listeners = new Set();
    this._started = false;
    this._probePromise = null;
    this._lastProbeAt = 0;
    this._lastProbeResult = null;
    this._onOnline = () => {
      this.verifyConnectivity({ force: true }).catch(() => this.setOnline(true));
    };
    this._onOffline = () => this.setOnline(false);

    this._publishGlobal();
  }

  start() {
    if (this._started || typeof window === 'undefined') return;
    window.addEventListener('online', this._onOnline);
    window.addEventListener('offline', this._onOffline);
    this._started = true;
    this._publishGlobal();
    if (window.cravitiDesktop?.isElectron === true) {
      this.verifyConnectivity({ force: true }).catch(() => {});
    }
  }

  async verifyConnectivity({ timeoutMs = 2500, force = false } = {}) {
    if (typeof window === 'undefined') return this._state.online;

    const now = Date.now();
    if (!force && this._lastProbeResult !== null && now - this._lastProbeAt < 4000) {
      return this._lastProbeResult;
    }
    if (this._probePromise) {
      return this._probePromise;
    }

    this._probePromise = (async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          this.setOnline(false);
          this._lastProbeResult = false;
          this._lastProbeAt = Date.now();
          return false;
        }

        if (window.cravitiDesktop?.network?.status) {
          const osNet = await window.cravitiDesktop.network.status().catch(() => null);
          if (osNet && osNet.online === false) {
            this.setOnline(false);
            this._lastProbeResult = false;
            this._lastProbeAt = Date.now();
            return false;
          }
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(`${env.API_BASE_URL}/health`, {
            signal: controller.signal,
            cache: 'no-store',
          });
          clearTimeout(timer);
          const ok = Boolean(res && res.ok);
          this.setOnline(ok);
          this._lastProbeResult = ok;
          this._lastProbeAt = Date.now();
          return ok;
        } catch {
          clearTimeout(timer);
          this.setOnline(false);
          this._lastProbeResult = false;
          this._lastProbeAt = Date.now();
          return false;
        }
      } finally {
        this._probePromise = null;
      }
    })();

    return this._probePromise;
  }

  stop() {
    if (!this._started || typeof window === 'undefined') return;
    window.removeEventListener('online', this._onOnline);
    window.removeEventListener('offline', this._onOffline);
    this._started = false;
  }

  setOnline(isOnline) {
    const nextOnline = Boolean(isOnline);
    const previous = this._state;
    this._lastProbeResult = nextOnline;
    this._lastProbeAt = Date.now();
    if (previous.online === nextOnline) return;

    if (!nextOnline) {
      console.info('[DesktopDebug] Offline Detected');
    } else {
      console.info('[DesktopDebug] Online Detected');
    }

    this._state = {
      online: nextOnline,
      status: nextOnline ? 'online' : 'offline',
      lastChangedAt: new Date().toISOString(),
    };
    this._publishGlobal();

    for (const listener of this._listeners) {
      try {
        listener(this._state, previous);
      } catch (err) {
        console.error('[NetworkMonitor] Listener error:', err);
      }
    }
  }

  getState() {
    return { ...this._state };
  }

  isOnline() {
    return this._state.online;
  }

  isOffline() {
    return !this._state.online;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _publishGlobal() {
    if (typeof window !== 'undefined') {
      window.__CRAVITI_NETWORK_STATE__ = this.getState();
    }
  }
}

export const networkMonitor = new NetworkMonitor();
export default networkMonitor;
