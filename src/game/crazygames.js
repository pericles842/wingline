/**
 * Lightweight, fault-tolerant CrazyGames SDK v3 integration.
 * - On CrazyGames (crazygames.com / crazygames.dev): initializes SDK v3, reports
 *   gameplayStart / gameplayStop / happytime, and flags `isCrazyGames = true` so
 *   external crypto/donation buttons are hidden per CrazyGames store policy.
 * - Outside CrazyGames (Vercel, localhost, itch.io, offline): safely no-ops and
 *   keeps `isCrazyGames = false` so the standalone build works untouched.
 */
class CrazyGamesBridge {
  constructor() {
    this.sdk = null;
    this.ready = false;
    this.gameplayActive = false;
    this.isCrazyGames = this._detectPlatform();
  }

  _detectPlatform() {
    try {
      const host = (window.location?.hostname || '').toLowerCase();
      const ref = (document.referrer || '').toLowerCase();
      const search = (window.location?.search || '').toLowerCase();
      if (
        host.includes('crazygames') ||
        host.includes('1001juegos') ||
        ref.includes('crazygames') ||
        ref.includes('1001juegos') ||
        search.includes('crazygames=1')
      ) {
        return true;
      }
      if (window.CrazyGames?.SDK?.environment === 'crazygames') {
        return true;
      }
    } catch {
      // Ignore cross-origin frame access errors
    }
    return false;
  }

  async init(onPlatformDetected) {
    try {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk || typeof sdk.init !== 'function') return;
      await sdk.init();
      this.sdk = sdk;
      this.ready = true;
      if (sdk.environment === 'crazygames') {
        this.isCrazyGames = true;
        onPlatformDetected?.(true);
      }
      // Signal that initial load is complete
      sdk.game?.loadingStop?.();
    } catch {
      // Safe fallback outside CrazyGames or when script is blocked
    }
  }

  gameplayStart() {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {}
  }

  gameplayStop() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {}
  }

  happytime() {
    try {
      this.sdk?.game?.happytime?.();
    } catch {}
  }
}

export const crazyGames = new CrazyGamesBridge();
