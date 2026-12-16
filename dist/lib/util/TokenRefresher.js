"use strict";
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var _a, _TokenRefresher_timer, _TokenRefresher_failures, _TokenRefresher_running, _TokenRefresher_generation, _TokenRefresher_clearTimer, _TokenRefresher_getCredentials, _TokenRefresher_schedule, _TokenRefresher_doRefresh, _TokenRefresher_store;
Object.defineProperty(exports, "__esModule", { value: true });
exports.getJWTClaims = getJWTClaims;
exports.setCookieValue = setCookieValue;
const SoundCloudContext_1 = __importDefault(require("../SoundCloudContext"));
const model_1 = __importDefault(require("../model"));
const soundcloud_fetch_1 = __importDefault(require("soundcloud-fetch"));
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
class RefreshRejectedError extends Error {
}
function getJWTClaims(token) {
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
function getCookieValue(cookie, name) {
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
function setCookieValue(cookie, name, value) {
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
class TokenRefresher {
    static start() {
        this.stop();
        __classPrivateFieldSet(this, _a, 0, "f", _TokenRefresher_failures);
        __classPrivateFieldGet(this, _a, "m", _TokenRefresher_schedule).call(this);
    }
    static stop() {
        var _b;
        __classPrivateFieldSet(this, _a, (_b = __classPrivateFieldGet(this, _a, "f", _TokenRefresher_generation), _b++, _b), "f", _TokenRefresher_generation);
        __classPrivateFieldGet(this, _a, "m", _TokenRefresher_clearTimer).call(this);
    }
    static refresh() {
        if (!__classPrivateFieldGet(this, _a, "f", _TokenRefresher_running)) {
            __classPrivateFieldSet(this, _a, __classPrivateFieldGet(this, _a, "m", _TokenRefresher_doRefresh).call(this).finally(() => {
                __classPrivateFieldSet(this, _a, null, "f", _TokenRefresher_running);
            }), "f", _TokenRefresher_running);
        }
        return __classPrivateFieldGet(this, _a, "f", _TokenRefresher_running);
    }
}
_a = TokenRefresher, _TokenRefresher_clearTimer = function _TokenRefresher_clearTimer() {
    if (__classPrivateFieldGet(this, _a, "f", _TokenRefresher_timer)) {
        clearTimeout(__classPrivateFieldGet(this, _a, "f", _TokenRefresher_timer));
        __classPrivateFieldSet(this, _a, null, "f", _TokenRefresher_timer);
    }
}, _TokenRefresher_getCredentials = function _TokenRefresher_getCredentials() {
    const type = SoundCloudContext_1.default.getConfigValue('credentialsType');
    if (type === 'cookie') {
        const cookie = SoundCloudContext_1.default.getConfigValue('cookie');
        return {
            accessToken: getCookieValue(cookie, 'oauth_token'),
            refreshToken: getCookieValue(cookie, 'oauth_refresh_token')
        };
    }
    return {
        accessToken: SoundCloudContext_1.default.getConfigValue('accessToken').trim().replace(/^OAuth\s+/i, ''),
        refreshToken: SoundCloudContext_1.default.getConfigValue('refreshToken').trim()
    };
}, _TokenRefresher_schedule = function _TokenRefresher_schedule(delaySec) {
    __classPrivateFieldGet(this, _a, "m", _TokenRefresher_clearTimer).call(this);
    const creds = __classPrivateFieldGet(this, _a, "m", _TokenRefresher_getCredentials).call(this);
    if (!creds || !creds.accessToken || !creds.refreshToken) {
        SoundCloudContext_1.default.getLogger().info('[soundcloud] No refresh token configured - access token will not be renewed automatically.');
        return;
    }
    if (delaySec === undefined) {
        const exp = getJWTClaims(creds.accessToken).exp;
        if (typeof exp !== 'number') {
            SoundCloudContext_1.default.getLogger().info('[soundcloud] Access token has no expiry - not scheduling a refresh.');
            return;
        }
        delaySec = Math.max(exp - Math.floor(Date.now() / 1000) - REFRESH_BUFFER, 0);
        SoundCloudContext_1.default.getLogger().info(`[soundcloud] Access token expires ${new Date(exp * 1000).toISOString()}, refresh in ${Math.round(delaySec / 60)} min.`);
    }
    const generation = __classPrivateFieldGet(this, _a, "f", _TokenRefresher_generation);
    const wait = Math.min(delaySec, MAX_WAIT);
    __classPrivateFieldSet(this, _a, setTimeout(() => {
        __classPrivateFieldSet(this, _a, null, "f", _TokenRefresher_timer);
        if (generation !== __classPrivateFieldGet(this, _a, "f", _TokenRefresher_generation)) {
            return;
        }
        if (wait < delaySec) {
            // Long wait split up: re-evaluate from current config.
            __classPrivateFieldGet(this, _a, "m", _TokenRefresher_schedule).call(this);
            return;
        }
        void this.refresh();
    }, wait * 1000), "f", _TokenRefresher_timer);
}, _TokenRefresher_doRefresh = async function _TokenRefresher_doRefresh() {
    var _b;
    const generation = __classPrivateFieldGet(this, _a, "f", _TokenRefresher_generation);
    const creds = __classPrivateFieldGet(this, _a, "m", _TokenRefresher_getCredentials).call(this);
    if (!creds || !creds.refreshToken) {
        return;
    }
    try {
        const clientId = getJWTClaims(creds.accessToken).client_id || await soundcloud_fetch_1.default.generateClientId();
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
        if ([400, 401, 403].includes(response.status)) {
            throw new RefreshRejectedError(`SoundCloud rejected the refresh token (HTTP ${response.status})`);
        }
        if (!response.ok) {
            throw Error(`Token endpoint returned HTTP ${response.status}`);
        }
        const data = await response.json();
        if (typeof data.access_token !== 'string' || !data.access_token) {
            throw Error('Token endpoint response has no access_token');
        }
        if (generation !== __classPrivateFieldGet(this, _a, "f", _TokenRefresher_generation)) {
            // Credentials were changed by the user while we were refreshing.
            return;
        }
        const newRefreshToken = typeof data.refresh_token === 'string' && data.refresh_token ? data.refresh_token : creds.refreshToken;
        __classPrivateFieldGet(this, _a, "m", _TokenRefresher_store).call(this, data.access_token, newRefreshToken);
        __classPrivateFieldSet(this, _a, 0, "f", _TokenRefresher_failures);
        SoundCloudContext_1.default.getLogger().info('[soundcloud] Access token refreshed.');
        __classPrivateFieldGet(this, _a, "m", _TokenRefresher_schedule).call(this);
    }
    catch (error) {
        if (generation !== __classPrivateFieldGet(this, _a, "f", _TokenRefresher_generation)) {
            return;
        }
        if (error instanceof RefreshRejectedError) {
            SoundCloudContext_1.default.getLogger().error(`[soundcloud] ${error.message}. Enter new credentials in the plugin settings.`);
            SoundCloudContext_1.default.toast('error', SoundCloudContext_1.default.getI18n('SOUNDCLOUD_ERR_REFRESH_REJECTED'));
            return;
        }
        const delay = Math.min(RETRY_DELAY_MIN * 2 ** __classPrivateFieldGet(this, _a, "f", _TokenRefresher_failures), RETRY_DELAY_MAX);
        __classPrivateFieldSet(this, _a, (_b = __classPrivateFieldGet(this, _a, "f", _TokenRefresher_failures), _b++, _b), "f", _TokenRefresher_failures);
        SoundCloudContext_1.default.getLogger().warn(`[soundcloud] Refreshing access token failed, retrying in ${delay}s: ${error?.message || error}`);
        __classPrivateFieldGet(this, _a, "m", _TokenRefresher_schedule).call(this, delay);
    }
}, _TokenRefresher_store = function _TokenRefresher_store(accessToken, refreshToken) {
    if (SoundCloudContext_1.default.getConfigValue('credentialsType') === 'cookie') {
        let cookie = SoundCloudContext_1.default.getConfigValue('cookie');
        cookie = setCookieValue(cookie, 'oauth_refresh_token', refreshToken);
        cookie = setCookieValue(cookie, 'oauth_token', accessToken);
        SoundCloudContext_1.default.setConfigValue('cookie', cookie);
        SoundCloudContext_1.default.saveConfig();
        model_1.default.setCookie(cookie);
    }
    else {
        // Refresh token first: the old one is already spent.
        SoundCloudContext_1.default.setConfigValue('refreshToken', refreshToken);
        SoundCloudContext_1.default.setConfigValue('accessToken', accessToken);
        SoundCloudContext_1.default.saveConfig();
        model_1.default.setAccessToken(accessToken);
    }
};
_TokenRefresher_timer = { value: null };
_TokenRefresher_failures = { value: 0 };
_TokenRefresher_running = { value: null };
// Bumped on every (re)start so stale timers and refreshes are ignored.
_TokenRefresher_generation = { value: 0 };
exports.default = TokenRefresher;
//# sourceMappingURL=TokenRefresher.js.map