import sc from '../SoundCloudContext';
import Model from '../model';
import SoundCloud from 'soundcloud-fetch';

/**
 * Keeps the SoundCloud access token valid.
 *
 * Since SoundCloud's new login flow, the web player's `oauth_token` is a JWT
 * that expires within about a day. The web player renews it with the
 * `oauth_refresh_token` cookie against the token endpoint below. This class
 * does the same, so the user only has to paste their credentials once.
 *
 * Refresh tokens are single use: every refresh returns a new one, which is
 * written to the plugin config before anything else.
 */

const TOKEN_URL = 'https://secure.soundcloud.com/oauth/token';
// Refresh this many seconds before the access token expires.
const REFRESH_BUFFER = 600;
// Retry delays after temporary errors (network, 429, 5xx).
const RETRY_DELAY_MIN = 60;
const RETRY_DELAY_MAX = 900;
// Longest single wait; the schedule is re-evaluated after it.
const MAX_WAIT = 12 * 3600;

interface Credentials {
  accessToken: string;
  refreshToken: string;
}

class RefreshRejectedError extends Error {}

export function getJWTClaims(token: string): Record<string, any> {
  const parts = token.trim().replace(/^OAuth\s+/i, '').split('.');
  if (parts.length !== 3) {
    return {};
  }
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return claims && typeof claims === 'object' ? claims : {};
  }
  catch {
    return {};
  }
}

function getCookieValue(cookie: string, name: string): string {
  for (const part of cookie.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      const value = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(value);
      }
      catch {
        return value;
      }
    }
  }
  return '';
}

export function setCookieValue(cookie: string, name: string, value: string): string {
  let found = false;
  const parts = cookie.split(';').map((part) => {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      found = true;
      const leading = part.match(/^\s*/)?.[0] || '';
      return `${leading}${name}=${value}`;
    }
    return part;
  });
  if (!found) {
    parts.push(` ${name}=${value}`);
  }
  return parts.join(';');
}

export default class TokenRefresher {

  static #timer: NodeJS.Timeout | null = null;
  static #failures = 0;
  static #running: Promise<void> | null = null;
  // Bumped on every (re)start so stale timers and refreshes are ignored.
  static #generation = 0;

  static start() {
    this.stop();
    this.#failures = 0;
    this.#schedule();
  }

  static stop() {
    this.#generation++;
    this.#clearTimer();
  }

  static #clearTimer() {
    if (this.#timer) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  static #getCredentials(): Credentials | null {
    const type = sc.getConfigValue('credentialsType');
    if (type === 'cookie') {
      const cookie = sc.getConfigValue('cookie');
      return {
        accessToken: getCookieValue(cookie, 'oauth_token'),
        refreshToken: getCookieValue(cookie, 'oauth_refresh_token')
      };
    }
    return {
      accessToken: sc.getConfigValue('accessToken').trim().replace(/^OAuth\s+/i, ''),
      refreshToken: sc.getConfigValue('refreshToken').trim()
    };
  }

  static #schedule(delaySec?: number) {
    this.#clearTimer();
    const creds = this.#getCredentials();
    if (!creds || !creds.accessToken || !creds.refreshToken) {
      sc.getLogger().info('[soundcloud] No refresh token configured - access token will not be renewed automatically.');
      return;
    }
    if (delaySec === undefined) {
      const exp = getJWTClaims(creds.accessToken).exp;
      if (typeof exp !== 'number') {
        sc.getLogger().info('[soundcloud] Access token has no expiry - not scheduling a refresh.');
        return;
      }
      delaySec = Math.max(exp - Math.floor(Date.now() / 1000) - REFRESH_BUFFER, 0);
      sc.getLogger().info(`[soundcloud] Access token expires ${new Date(exp * 1000).toISOString()}, refresh in ${Math.round(delaySec / 60)} min.`);
    }
    const generation = this.#generation;
    const wait = Math.min(delaySec, MAX_WAIT);
    this.#timer = setTimeout(() => {
      this.#timer = null;
      if (generation !== this.#generation) {
        return;
      }
      if (wait < delaySec) {
        // Long wait split up: re-evaluate from current config.
        this.#schedule();
        return;
      }
      void this.refresh();
    }, wait * 1000);
  }

  static refresh(): Promise<void> {
    if (!this.#running) {
      this.#running = this.#doRefresh().finally(() => {
        this.#running = null;
      });
    }
    return this.#running;
  }

  static async #doRefresh() {
    const generation = this.#generation;
    const creds = this.#getCredentials();
    if (!creds || !creds.refreshToken) {
      return;
    }
    try {
      const clientId = getJWTClaims(creds.accessToken).client_id || await SoundCloud.generateClientId();
      const response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: new URLSearchParams({
          client_id: clientId,
          grant_type: 'refresh_token',
          refresh_token: creds.refreshToken
        }).toString(),
        signal: AbortSignal.timeout(30000)
      });
      if ([ 400, 401, 403 ].includes(response.status)) {
        throw new RefreshRejectedError(`SoundCloud rejected the refresh token (HTTP ${response.status})`);
      }
      if (!response.ok) {
        throw Error(`Token endpoint returned HTTP ${response.status}`);
      }
      const data = await response.json() as Record<string, any>;
      if (typeof data.access_token !== 'string' || !data.access_token) {
        throw Error('Token endpoint response has no access_token');
      }
      if (generation !== this.#generation) {
        // Credentials were changed by the user while we were refreshing.
        return;
      }
      const newRefreshToken = typeof data.refresh_token === 'string' && data.refresh_token ? data.refresh_token : creds.refreshToken;
      this.#store(data.access_token, newRefreshToken);
      this.#failures = 0;
      sc.getLogger().info('[soundcloud] Access token refreshed.');
      this.#schedule();
    }
    catch (error: any) {
      if (generation !== this.#generation) {
        return;
      }
      if (error instanceof RefreshRejectedError) {
        sc.getLogger().error(`[soundcloud] ${error.message}. Enter new credentials in the plugin settings.`);
        sc.toast('error', sc.getI18n('SOUNDCLOUD_ERR_REFRESH_REJECTED'));
        return;
      }
      const delay = Math.min(RETRY_DELAY_MIN * 2 ** this.#failures, RETRY_DELAY_MAX);
      this.#failures++;
      sc.getLogger().warn(`[soundcloud] Refreshing access token failed, retrying in ${delay}s: ${error?.message || error}`);
      this.#schedule(delay);
    }
  }

  static #store(accessToken: string, refreshToken: string) {
    if (sc.getConfigValue('credentialsType') === 'cookie') {
      let cookie = sc.getConfigValue('cookie');
      cookie = setCookieValue(cookie, 'oauth_refresh_token', refreshToken);
      cookie = setCookieValue(cookie, 'oauth_token', accessToken);
      sc.setConfigValue('cookie', cookie);
      sc.saveConfig();
      Model.setCookie(cookie);
    }
    else {
      // Refresh token first: the old one is already spent.
      sc.setConfigValue('refreshToken', refreshToken);
      sc.setConfigValue('accessToken', accessToken);
      sc.saveConfig();
      Model.setAccessToken(accessToken);
    }
  }
}
