
import { jwt } from "../auth/jwt";
import jwtLib from 'jsonwebtoken';
import { Envs } from "../registerEnvs";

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

export const verifyJwt = async (idToken: string, env: Envs) => {
    const promise = new Promise<IdToken>((resolve, reject) => {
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
