/* Shared helpers for the popup. No chrome.* calls here, so this file can be tested in Node. */
(function (root) {
  'use strict';

  const DEFAULT_URL = 'http://volumio.local';
  const ENDPOINT = 'soundcloud';

  /** "volumio.local" / "192.168.1.5:3000/" -> "http://volumio.local" / "http://192.168.1.5:3000" */
  function normalizeUrl(input) {
    let s = String(input || '').trim();
    if (!s) {
      return '';
    }
    if (!/^https?:\/\//i.test(s)) {
      s = 'http://' + s;
    }
    let url;
    try {
      url = new URL(s);
    }
    catch (e) {
      return '';
    }
    return url.origin;
  }

  function jwtClaims(value) {
    const parts = String(value || '').replace(/^OAuth\s+/i, '').split('.');
    if (parts.length !== 3) {
      return {};
    }
    try {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(Array.prototype.map.call(atob(b64 + '='.repeat((4 - b64.length % 4) % 4)),
        (c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
      const claims = JSON.parse(json);
      return claims && typeof claims === 'object' ? claims : {};
    }
    catch (e) {
      return {};
    }
  }

  function decode(value) {
    try {
      return decodeURIComponent(value);
    }
    catch (e) {
      return value;
    }
  }

  /**
   * Looks at soundcloud.com cookies without relying on their names: a
   * SoundCloud login is a JWT with client_id and exp. Returns
   * { signedIn, expiresAt (ms) }. The plugin does the real recognition.
   */
  function loginInfo(cookies) {
    const now = Date.now() / 1000;
    const jwts = (cookies || [])
      .map((c) => jwtClaims(decode(c.value)))
      .filter((c) => typeof c.exp === 'number' && typeof c.client_id === 'string');
    const valid = jwts.filter((c) => c.exp > now).sort((a, b) => b.exp - a.exp);
    if (valid.length > 0) {
      return { signedIn: true, expiresAt: valid[0].exp * 1000 };
    }
    return { signedIn: false, expiresAt: jwts.length ? Math.max(...jwts.map((c) => c.exp)) * 1000 : null };
  }

  /** URL to pass to chrome.cookies.remove() for a cookie from chrome.cookies.getAll(). */
  function cookieUrl(cookie) {
    const host = String(cookie.domain || '').replace(/^\./, '');
    return (cookie.secure ? 'https://' : 'http://') + host + (cookie.path || '/');
  }

  class VolumioError extends Error {
    constructor(code, message) {
      super(message || code);
      this.code = code;
    }
  }

  /**
   * Calls the SoundCloud plugin's REST endpoint on Volumio.
   * Volumio answers { success, data } or { success: false, error }.
   */
  async function callVolumio(baseUrl, data, fetchImpl) {
    const doFetch = fetchImpl || fetch;
    let response;
    try {
      response = await doFetch(baseUrl + '/api/v1/pluginEndpoint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: ENDPOINT, data }),
        signal: AbortSignal.timeout(10000)
      });
    }
    catch (e) {
      throw new VolumioError('unreachable', e && e.message);
    }
    if (!response.ok) {
      throw new VolumioError('http', 'HTTP ' + response.status);
    }
    let json;
    try {
      json = await response.json();
    }
    catch (e) {
      throw new VolumioError('notVolumio');
    }
    if (!json || json.success !== true) {
      // Endpoint not registered: plugin missing, disabled or too old.
      throw new VolumioError('noPlugin', json && json.error ? String(json.error) : '');
    }
    return json.data;
  }

  root.ScVolumio = { DEFAULT_URL, normalizeUrl, jwtClaims, loginInfo, cookieUrl, callVolumio, VolumioError };
})(typeof window !== 'undefined' ? window : globalThis);
