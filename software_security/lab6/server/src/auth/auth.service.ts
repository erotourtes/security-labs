import { FastifyInstance } from "fastify";
import { ResultAsync } from "neverthrow";
import { Envs } from "../registerEnvs";
import { isCloseToExpiry } from "./helpers/helpers";
import { getAuthStorage, UserStorage } from "./helpers/storage";
import { IdToken, verifyAuth0JwtResult } from "./helpers/verifyJwt";

export type TokenResponse = { access_token: string; refresh_token: string, id_token: string, scope: string, expires_in: number, token_type: string }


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
    const userResult = await verifyAuth0JwtResult({ token: data.id_token, envs: config });
    if (userResult.isErr()) {
        throw new Error('Failed to verify ID token', { cause: userResult.error });
    }

    const user = userResult.value;
    await storage.update(user.sub, (existing) => {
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

export const auth = {
    refreshTokenIfNeeded: ResultAsync.fromThrowable(refreshTokenIfNeeded, (e) => e as Error),
}
