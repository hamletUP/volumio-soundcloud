export declare function getJWTClaims(token: string): Record<string, any>;
export default class TokenRefresher {
    #private;
    static start(): void;
    static stop(): void;
    static refresh(): Promise<void>;
}
//# sourceMappingURL=TokenRefresher.d.ts.map