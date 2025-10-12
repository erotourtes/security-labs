
import jwtLib from 'jsonwebtoken';
import { ResultAsync } from "neverthrow";
import { Envs } from "../../registerEnvs";
import { jwt } from './jwt';

export type IdToken = {
    nickname: string,
    name: string,
    picture: string,
    email: string,
    email_verified: Boolean,
    iss: string,
    sub: string,
    aud: string,
    iat: number,
    exp: number
}

const verifyJwt = async (idToken: string | undefined, env: Envs) => {
    const promise = new Promise<IdToken>((resolve, reject) => {
        if (!idToken) {
            return reject(new Error('No token provided'));
        }

        const client = jwt.getClient();

        const getKey: jwtLib.GetPublicKeyOrSecret = (header, callback) => {
            client.getSigningKey(header.kid, function (err, key) {
                // @ts-ignore
                const signingKey = key?.publicKey || key?.rsaPublicKey;
                callback(null, signingKey);
            });
        }


        jwtLib.verify(idToken, getKey, {
            audience: env.auth0ClientId,
            issuer: `https://${env.auth0Domain}/`,
            algorithms: ['RS256'],
        }, function (err, decoded) {
            if (err || !decoded) {
                return reject(err);
            }
            resolve(decoded as IdToken);
        });
    });
    return await promise;
}

export const verifyJwtResult = ResultAsync.fromThrowable(verifyJwt, (e) => e as Error);
