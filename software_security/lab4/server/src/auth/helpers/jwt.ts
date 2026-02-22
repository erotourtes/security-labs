import jwksClient from 'jwks-rsa';
import { Envs } from '../../registerEnvs';

let client: jwksClient.JwksClient | null = null;

const setClient = (envs: Envs) => {
    client = jwksClient({
        jwksUri: `https://${envs.auth0Domain}/.well-known/jwks.json`
    });
}

const getClient = () => {
    if (!client) {
        throw new Error('JWT client not initialized');
    }
    return client
};

export const jwt = {
    setClient,
    getClient
}
