export interface CredentialsInput {
    accessToken: string;
    refreshToken: string;
    cookie: string;
}
export declare function getCookieValue(cookie: string, name: string): string;
/**
 * Cleans up what the user pasted:
 * - strips "OAuth " prefixes, quotes and "name=" prefixes from the token fields;
 * - takes oauth_token / oauth_refresh_token from a pasted cookie string when the
 *   token fields are empty (or hold the whole cookie string);
 * - stores the cookie string without those two, so stale copies are never sent.
 */
export declare function normalizeCredentials(input: CredentialsInput): CredentialsInput;
/**
 * Converts configs from 2.1.0 and earlier (Cookie mode with the token inside
 * the cookie string) to the current layout.
 */
export declare function migrateLegacyConfig(): void;
/** Hands the configured credentials to the SoundCloud API client. */
export declare function applyCredentials(): void;
//# sourceMappingURL=Credentials.d.ts.map