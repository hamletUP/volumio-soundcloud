export declare function getJWTClaims(token: string): Record<string, any>;
export declare function setCookieValue(cookie: string, name: string, value: string): string;
export default class TokenRefresher {
    #private;
    static start(): void;
    static stop(): void;
    static refresh(): Promise<void>;
}
//# sourceMappingURL=TokenRefresher.d.ts.map