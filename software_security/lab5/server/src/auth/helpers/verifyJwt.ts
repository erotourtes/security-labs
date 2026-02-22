import * as jose from "jose";
import { ResultAsync } from "neverthrow";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Envs } from "../../registerEnvs";

const tokenEncrypt = async ({ envs, token }: { envs: Envs, token: string }) => {
    const keys = await getServerKeys();
    const publicKeyObj = await jose.importSPKI(keys.publicKey, 'RSA-OAEP-256');
    const encoded = new TextEncoder().encode(token);
    const encryptedJwt = await new jose.CompactEncrypt(encoded)
        .setProtectedHeader({ alg: 'RSA-OAEP-256', enc: 'A256GCM' })
        .encrypt(publicKeyObj);
    return encryptedJwt;
};

const tokenDecrypt = async ({ envs, encryptedToken }: { envs: Envs, encryptedToken: string }) => {
    const keys = await getServerKeys();
    const privateKeyObj = await jose.importPKCS8(keys.privateKey, 'RSA-OAEP-256');
    const decrypted = await jose.compactDecrypt(encryptedToken, privateKeyObj);
    const decoded = new TextDecoder().decode(decrypted.plaintext);

    const payload = await verifyAuth0Jwt({ token: decoded, envs });
    return payload;
};

export const Token = {
    encrypt: ResultAsync.fromThrowable(tokenEncrypt, (e) => e as Error),
    decrypt: ResultAsync.fromThrowable(tokenDecrypt, (e) => e as Error),
}


const getPublicAuth0Key = (() => {
    let pem: string | null = null;

    return async (env: Envs) => {
        try {
            const pemUrl = `https://${env.auth0Domain}/pem`;
            const pemResponse = await fetch(pemUrl);
            if (!pemResponse.ok) {
                const err = await pemResponse.text();
                throw new Error(err);
            }

            pem = await pemResponse.text();
        } catch (e) {
            throw new Error('Failed to fetch PEM keys', { cause: e });
        }

        return pem;
    };
})();


const getServerKeys = (() => {
    const keys = path.join(__dirname, '../../../secrets');
    const privateKeyPath = path.join(keys, 'private_key.pem.ignore');
    const publicKeyPath = path.join(keys, 'public_key.pem.ignore');

    let privateKey: string | null = null;
    let publicKey: string | null = null;

    return async () => {
        try {
            if (!privateKey || !publicKey) {
                const [priv, pub] = await Promise.all([
                    fs.readFile(privateKeyPath, 'utf-8'),
                    fs.readFile(publicKeyPath, 'utf-8'),
                ]);
                privateKey = priv;
                publicKey = pub;
            }
        } catch (e) {
            throw new Error('Failed to read server keys', { cause: e });
        }

        return { privateKey, publicKey };
    }
})();

export type IdToken = {
    nickname: string;
    name: string;
    picture: string;
    email: string;
    email_verified: Boolean;
    iss: string;
    sub: string;
    aud: string;
    iat: number;
    exp: number;
};


export const verifyAuth0Jwt = async ({ token, envs }: { token: string | undefined, envs: Envs }) => {
    if (!token) {
        throw new Error('No token provided');
    }

    const pemString = await getPublicAuth0Key(envs);
    const pem = await jose.importX509(pemString, 'RS256');
    const verified = await jose.jwtVerify<IdToken>(token, pem, {
        audience: envs.auth0ClientId,
        issuer: `https://${envs.auth0Domain}/`,
        algorithms: ['RS256'],
    });

    return verified.payload;
}
