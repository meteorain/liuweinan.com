import { SignJWT, importPKCS8 } from 'jose';
import { API_JWT_PRIVATE_KEY } from 'astro:env/server';

const JWT_ISS = 'yuhang.ch';
const JWT_AUD = 'api.yuhang.ch';
const JWT_TTL_SECONDS = 60;

/** Normalize PEM from env: quoted, real newlines, or `\n` / `\\n` escapes. */
export function normalizePem(pem: string): string {
    let s = pem.trim();
    if (
        (s.startsWith('"') && s.endsWith('"')) ||
        (s.startsWith("'") && s.endsWith("'"))
    ) {
        s = s.slice(1, -1);
    }
    for (let i = 0; i < 3 && s.includes('\\n'); i++) {
        s = s.replace(/\\n/g, '\n');
    }
    return s.replace(/\r\n/g, '\n').trim();
}

export function requiredScope(method: string): 'read' | 'write' {
    const m = method.toUpperCase();
    return m === 'GET' || m === 'HEAD' || m === 'OPTIONS' ? 'read' : 'write';
}

let cachedKey: CryptoKey | null = null;
let cachedKeySource: string | null = null;

async function getPrivateKey(pem: string): Promise<CryptoKey> {
    if (cachedKey && cachedKeySource === pem) return cachedKey;
    cachedKey = await importPKCS8(normalizePem(pem), 'EdDSA');
    cachedKeySource = pem;
    return cachedKey;
}

const tokenCache = new Map<'read' | 'write', { token: string; expiresAt: number }>();

export async function signApiJwt(scope: 'read' | 'write'): Promise<string> {
    if (!API_JWT_PRIVATE_KEY) {
        throw new Error('API_JWT_PRIVATE_KEY is not set');
    }

    const cached = tokenCache.get(scope);
    if (cached && cached.expiresAt > Date.now()) return cached.token;

    const key = await getPrivateKey(API_JWT_PRIVATE_KEY);
    const token = await new SignJWT({ scope })
        .setProtectedHeader({ alg: 'EdDSA' })
        .setIssuer(JWT_ISS)
        .setAudience(JWT_AUD)
        .setIssuedAt()
        .setExpirationTime(`${JWT_TTL_SECONDS}s`)
        .sign(key);

    tokenCache.set(scope, {
        token,
        expiresAt: Date.now() + (JWT_TTL_SECONDS - 10) * 1000,
    });
    return token;
}

/** Short-lived Ed25519 JWT for SSR → api.yuhang.ch. */
export async function getApiAuthorizationHeader(method: string): Promise<string> {
    const jwt = await signApiJwt(requiredScope(method));
    return `Bearer ${jwt}`;
}
