import sc from '../SoundCloudContext';
import Model from '../model';

/**
 * SoundCloud credentials as the website stores them today:
 *
 * - `oauth_token`: access token (a JWT that expires within about a day),
 *   readable by the page's JavaScript.
 * - `oauth_refresh_token`: single-use refresh token. Not readable by the
 *   page's JavaScript, so it has to be copied from the browser's cookie
 *   storage (DevTools > Application > Cookies).
 * - Other cookies (`sc_anonymous_id`, `sc_session`, ...): only needed for
 *   "Add to play history".
 *
 * Plugin config:
 * - `accessToken`  = oauth_token
 * - `refreshToken` = oauth_refresh_token
 * - `cookie`       = optional extra cookies, stored without the two above
 * - `credentialsType` is derived: 'cookie' if extra cookies are set.
 */

const TOKEN_COOKIE = 'oauth_token';
const REFRESH_COOKIE = 'oauth_refresh_token';

export interface CredentialsInput {
  accessToken: string;
  refreshToken: string;
  cookie: string;
}

function splitCookie(cookie: string) {
  return cookie.split(';').map((part) => {
    const i = part.indexOf('=');
    return i > 0 ? { name: part.slice(0, i).trim(), value: part.slice(i + 1).trim() } : null;
  }).filter((p): p is { name: string; value: string } => !!p && !!p.name);
}

export function getCookieValue(cookie: string, name: string): string {
  const entry = splitCookie(cookie).find((p) => p.name === name);
  if (!entry) {
    return '';
  }
  try {
    return decodeURIComponent(entry.value);
  }
  catch {
    return entry.value;
  }
}

function removeCookies(cookie: string, names: string[]): string {
  return splitCookie(cookie)
    .filter((p) => !names.includes(p.name))
    .map((p) => `${p.name}=${p.value}`)
    .join('; ');
}

/**
 * Cleans up what the user pasted:
 * - strips "OAuth " prefixes, quotes and "name=" prefixes from the token fields;
 * - takes oauth_token / oauth_refresh_token from a pasted cookie string when the
 *   token fields are empty (or hold the whole cookie string);
 * - stores the cookie string without those two, so stale copies are never sent.
 */
export function normalizeCredentials(input: CredentialsInput): CredentialsInput {
  const clean = (value: string, name: string) => {
    let v = (value || '').trim();
    if (v.includes(`${name}=`) && v.includes(';')) {
      // Whole cookie string pasted into a token field.
      v = getCookieValue(v, name);
    }
    return v
      .replace(new RegExp(`^${name}=`), '')
      .replace(/^OAuth\s+/i, '')
      .replace(/^"(.*)"$/, '$1')
      .trim();
  };
  let cookie = (input.cookie || '').trim();
  const pasted = (input.accessToken || '').trim();
  if (!cookie && pasted.includes(';') && pasted.includes(`${TOKEN_COOKIE}=`)) {
    // Whole Cookie header pasted into the oauth_token field.
    cookie = pasted;
  }
  const accessToken = clean(input.accessToken, TOKEN_COOKIE) || getCookieValue(cookie, TOKEN_COOKIE);
  const refreshToken = clean(input.refreshToken, REFRESH_COOKIE) || getCookieValue(cookie, REFRESH_COOKIE);
  return {
    accessToken,
    refreshToken,
    cookie: removeCookies(cookie, [ TOKEN_COOKIE, REFRESH_COOKIE ])
  };
}

/**
 * Converts configs from 2.1.0 and earlier (Cookie mode with the token inside
 * the cookie string) to the current layout.
 */
export function migrateLegacyConfig() {
  const current = {
    accessToken: sc.getConfigValue('accessToken'),
    refreshToken: sc.getConfigValue('refreshToken'),
    cookie: sc.getConfigValue('cookie')
  };
  if (sc.getConfigValue('credentialsType') === 'cookie' && current.cookie.includes(`${TOKEN_COOKIE}=`)) {
    // In 2.1.0 Cookie mode the token lived in the cookie string.
    current.accessToken = '';
  }
  const next = normalizeCredentials(current);
  if (next.accessToken !== current.accessToken || next.refreshToken !== current.refreshToken || next.cookie !== current.cookie) {
    sc.setConfigValue('accessToken', next.accessToken);
    sc.setConfigValue('refreshToken', next.refreshToken);
    sc.setConfigValue('cookie', next.cookie);
    sc.saveConfig();
  }
}

/** Hands the configured credentials to the SoundCloud API client. */
export function applyCredentials() {
  const accessToken = sc.getConfigValue('accessToken');
  const cookie = sc.getConfigValue('cookie');
  if (accessToken && cookie) {
    sc.setConfigValue('credentialsType', 'cookie');
    Model.setCookie(`${cookie}; ${TOKEN_COOKIE}=${accessToken}`);
  }
  else {
    sc.setConfigValue('credentialsType', 'accessToken');
    Model.setAccessToken(accessToken);
  }
}
