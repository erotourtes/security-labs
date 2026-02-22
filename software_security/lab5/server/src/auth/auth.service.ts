import { FastifyInstance } from "fastify";
import { ResultAsync } from "neverthrow";
import { Envs } from "../registerEnvs";
import { isCloseToExpiry } from "./helpers/helpers";
import { getAuthStorage, UserStorage } from "./helpers/storage";
import { IdToken, Token, verifyAuth0Jwt } from "./helpers/verifyJwt";

export type TokenResponse = { access_token: string; refresh_token: string, id_token: string, scope: string, expires_in: number, token_type: string }

const authLoginWithPassword = async ({ app, data: { username, password } }: { app: FastifyInstance, data: { username: string, password: string } }) => {
    const config = app.getEnvs<Envs>();
    const connection = config.auth0ConnectionDb;
    const resourceOwnerPasswordUrl = `https://${config.auth0Domain}/oauth/token`;
    const audience = `https://${config.auth0Domain}/api/v2/`
    const body = {
        grant_type: 'password',
        username,
        password,
        scope: 'openid profile email offline_access',
        client_id: config.auth0ClientId,
        client_secret: config.auth0ClientSecret,
        audience,
        connection,
    };
    const response = await fetch(resourceOwnerPasswordUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        throw new Error('Failed to login with password', { cause: await response.text() });
    }

    const data = await response.json() as TokenResponse;

    const storage = getAuthStorage()
    const user = await verifyAuth0Jwt({ token: data.id_token, envs: config });

    await storage.update(user.sub, () => {
        const { refresh_token, ...user } = data;
        const result: UserStorage = {
            refreshToken: refresh_token,
            user,
        }
        return result;
    })

    return data;
}

const authRefreshToken = async ({ app, refreshToken }: { app: FastifyInstance, refreshToken: string }) => {
    const config = app.getEnvs<Envs>();
    const resourceOwnerPasswordUrl = `https://${config.auth0Domain}/oauth/token`;

    const body = {
        grant_type: 'refresh_token',
        client_id: config.auth0ClientId,
        client_secret: config.auth0ClientSecret,
        refresh_token: refreshToken,
    };
    const response = await fetch(resourceOwnerPasswordUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        throw new Error('Failed to refresh token', { cause: await response.text() });
    }

    const data = await response.json() as Omit<TokenResponse, 'refresh_token'>;

    const storage = getAuthStorage()
    const user = await Token.decrypt({ encryptedToken: data.id_token, envs: config });
    if (user.isErr()) {
        throw user.error
    }

    await storage.update(user.value.sub, (existing) => {
        if (!existing) {
            throw new Error('No existing user to update');
        }
        const result: UserStorage = {
            refreshToken: existing.refreshToken,
            user: data,
        }
        return result;
    });

    return data;
}

const refreshTokenIfNeeded = async ({ app, user }: { app: FastifyInstance, user: IdToken }) => {
    const shouldRefresh = isCloseToExpiry({ timeMs: user.exp });
    if (!shouldRefresh) {
        return;
    }

    const storage = getAuthStorage();
    const existing = await storage.get(user.sub);
    if (!existing) {
        return;
    }

    await authRefreshToken({ app, refreshToken: existing.refreshToken });
}

const authGetApiAccessToken = async ({ app }: { app: FastifyInstance }) => {
    const config = app.getEnvs<Envs>();
    const clientCredentialsUrl = `https://${config.auth0Domain}/oauth/token`;
    const audience = `https://${config.auth0Domain}/api/v2/`
    const body = {
        grant_type: 'client_credentials',
        client_id: config.auth0ClientId,
        client_secret: config.auth0ClientSecret,
        audience,
    };
    const response = await fetch(clientCredentialsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        throw new Error('Failed to get API access token', { cause: await response.text() });
    }

    const data = await response.json() as { access_token: string; scope: string; expires_in: number; token_type: string };
    return data;
}

const authRegisterUser = async ({ app, data: { email, password, name, username } }: { app: FastifyInstance, data: { email: string, password: string, name: string, username: string } }) => {
    const config = app.getEnvs<Envs>();
    const managementApiUrl = `https://${config.auth0Domain}/api/v2/users`;
    const tokenResponse = await authGetApiAccessToken({ app });
    const body = {
        email,
        password,
        name,
        username,
        connection: config.auth0ConnectionDb,
    };
    const response = await fetch(managementApiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${tokenResponse.access_token}`,
        },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        throw new Error('Failed to register user', { cause: await response.text() });
    }

    const data = await response.json();
    return data;
}

/**
 * [Auth0 Grant types][https://auth0.com/docs/get-started/applications/application-grant-types]
 * [oauth/token](https://auth0.com/docs/authenticate/protocols/oauth)  
 * [Auth0 Tutorial](https://auth0.com/docs/get-started/authentication-and-authorization-flow/resource-owner-password-flow/call-your-api-using-resource-owner-password-flow)
*/
export const auth = {
    loginWithPassword: ResultAsync.fromThrowable(authLoginWithPassword, (e) => e as Error),
    refreshToken: ResultAsync.fromThrowable(authRefreshToken, (e) => e as Error),
    refreshTokenIfNeeded: ResultAsync.fromThrowable(refreshTokenIfNeeded, (e) => e as Error),
    registerUser: ResultAsync.fromThrowable(authRegisterUser, (e) => e as Error),
}
