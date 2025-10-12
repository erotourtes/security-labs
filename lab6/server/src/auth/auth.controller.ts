import { FastifyPluginAsync, FastifyRequest } from "fastify";
import fp from 'fastify-plugin';
import * as jose from "jose";
import { Envs } from "../registerEnvs";
import { requireAuth } from "./helpers/auth.middleware";
import { Cookies, isProduction } from "./helpers/constants";
import { getRandState } from "./helpers/helpers";
import { getAuthStorage, getRedirectStorage } from "./helpers/storage";
import { verifyAuth0JwtResult } from "./helpers/verifyJwt";

export type TokenResponse = { access_token: string; refresh_token: string, id_token: string, scope: string, expires_in: number, token_type: string }

type State = { state: string }

export const authRoute: FastifyPluginAsync = fp(async (app) => {

    app.post('/auth/login', async (request, reply) => {
        const config = app.getEnvs<Envs>();
        const redirectUri = `http://${config.host}:${config.port}/auth/login/redirect`;
        const state = getRandState();
        const params = new URLSearchParams({
            response_type: 'code',
            client_id: config.auth0ClientId,
            redirect_uri: redirectUri,
            scope: 'openid profile email offline_access create:user_tickets',
            audience: `https://${config.auth0Domain}/api/v2/`,
            state,
        });
        const authorizeUrl = `https://${config.auth0Domain}/authorize?${params.toString()}`;

        const storage = getRedirectStorage();
        storage.update(state, () => ({ state }));

        const signedState = await new jose.SignJWT({ state } satisfies State)
            .setProtectedHeader({ alg: 'HS256' })
            .setExpirationTime("15m")
            .setIssuedAt()
            .sign(new TextEncoder().encode(config.jwtSecret));

        const ahead15min = new Date();
        ahead15min.setMinutes(ahead15min.getMinutes() + 15);

        return reply
            .setCookie(Cookies.session, signedState, {
                path: "/auth/login/redirect",
                httpOnly: true,
                sameSite: "lax",
                expires: ahead15min,
                secure: isProduction
            })
            .redirect(authorizeUrl);
    });

    app.get('/auth/login/redirect', async (request: FastifyRequest<{ Querystring: { code?: string, state?: string } }>, reply) => {
        const config = app.getEnvs<Envs>();
        const { code, state } = request.query;
        if (!code?.length || !state?.length) {
            return reply.status(400).send({ success: false, error: 'Fatal: no code or state provided' });
        }

        const { [Cookies.session]: sessionIdFromCookie } = request.cookies;
        if (!sessionIdFromCookie) {
            return reply.status(400).send({ success: false, error: 'No session cookie, please try to login again' });
        }
        const sessionState = await jose.jwtVerify<State>(sessionIdFromCookie, new TextEncoder().encode(config.jwtSecret));
        const session = await getRedirectStorage().get(state);
        if (!session) {
            return reply.status(400).send({ success: false, error: 'No session, please try to login again' });
        }

        const isStateValid = new Set([state, session.state, sessionState.payload.state]).size === 1
        if (!isStateValid) {
            return reply.status(400).send({ success: false, error: 'Invalid state' });
        }

        const redirectUri = `http://${config.host}:${config.port}/auth/login/redirect`;
        const tokenUrl = `https://${config.auth0Domain}/oauth/token`;
        const body = {
            grant_type: 'authorization_code',
            client_id: config.auth0ClientId,
            client_secret: config.auth0ClientSecret,
            code,
            redirect_uri: redirectUri,
        };

        const response = await fetch(tokenUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        const data = await response.json() as TokenResponse;
        if (!response.ok) {
            return reply.status(400).send({ success: false, error: data });
        }

        const userResult = await verifyAuth0JwtResult({ token: data.id_token, envs: config });
        if (userResult.isErr()) {
            return reply.status(400).send({ success: false, error: 'Failed to verify ID token', details: userResult.error });
        }
        const user = userResult.value;
        const storage = getAuthStorage();
        await storage.update(user.sub, () => {
            const { refresh_token, ...user } = data;
            const result = {
                refreshToken: refresh_token,
                user,
            }
            return result;
        });

        return reply
            .setCookie(Cookies.session, data.id_token, { path: "/", httpOnly: true, sameSite: true })
            .redirect("/refresh-page");
    });

    app.post('/auth/logout', async (request, reply) => {
        const { [Cookies.session]: token } = request.cookies;

        if (token) {
            try {
                const storage = getAuthStorage();
                const envs = app.getEnvs<Envs>();
                await verifyAuth0JwtResult({ token, envs }).andTee(async (user) => {
                    await storage.clear(user.sub);
                });
            } catch (e) {
                request.log.error('Failed to clear auth storage on logout');
            }
        }
        return reply.clearCookie(Cookies.session).redirect('/refresh-page');
    });

    app.get('/auth/me', { preHandler: requireAuth }, async (request, reply) => {
        const userResult = await request.getUser();
        if (userResult.isErr()) {
            return reply.status(401).send({ success: false, error: 'Unauthorized', details: userResult.error });
        }

        const user = userResult.value;
        return reply.send({ success: true, user: { name: user.name } });
    });

});
