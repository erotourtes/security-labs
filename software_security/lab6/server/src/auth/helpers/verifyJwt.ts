import * as jose from "jose";
import { Envs } from "../../registerEnvs";
import { ResultAsync } from "neverthrow";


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


const verifyAuth0Jwt = async ({ token, envs }: { token: string | undefined, envs: Envs }) => {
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

export const verifyAuth0JwtResult = ResultAsync.fromThrowable(verifyAuth0Jwt, (e) => e as Error);
