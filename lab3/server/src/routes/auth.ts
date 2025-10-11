import { FastifyPluginAsync, FastifyRequest } from "fastify";
import fp from 'fastify-plugin';
import { genSessionId, getRandState } from "../auth/helpers";
import { verifyJwt } from "../auth/verifyJwt";
import { Cookies } from "../constants";
import { Envs } from "../registerEnvs";

type TokenResponse = { access_token: string; refresh_token: string, id_token: string, scope: string, expires_in: number, token_type: string }

/**
 * [Auth0 Grant types][https://auth0.com/docs/get-started/applications/application-grant-types]
 * [oauth/token](https://auth0.com/docs/authenticate/protocols/oauth)  
 * [Auth0 Tutorial](https://auth0.com/docs/get-started/authentication-and-authorization-flow/resource-owner-password-flow/call-your-api-using-resource-owner-password-flow)
*/
export const authRoute: FastifyPluginAsync = fp(async (app) => {
    const sessions: Record<string, TokenResponse> = {};

    app.post('/auth/login', {
        schema: {
            body: {
                type: 'object',
                required: ['username', 'password'],
                properties: {
                    username: { type: 'string' },
                    password: { type: 'string' }
                }
            },
        }
    }, async (request: FastifyRequest<{ Body: { username: string; password: string } }>, reply) => {
        const { username, password } = request.body;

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

        const data = await response.json();
        if (!response.ok) {
            return reply.status(401).send({ success: false, error: data });
        }

        const sessionId = genSessionId();
        sessions[sessionId] = data;
        return reply.code(200).setCookie(Cookies.session, sessionId, { path: "/", httpOnly: true, sameSite: true }).send({ success: true, data });
    });

    app.post('/auth/refresh', async (request, reply) => {
        const { [Cookies.session]: sessionId } = request.cookies;

        const refreshToken = sessionId ? sessions[sessionId]?.refresh_token : null;
        if (!refreshToken) {
            return reply.status(401).send({ success: false, error: 'No refresh token, please login' });
        }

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

        const data = await response.json();
        if (!response.ok) {
            return reply.status(401).send({ success: false, error: data });
        }

        const user = await verifyJwt(data.id_token, config);

        return reply.send({ success: true, data, message: `Welcome back, ${user.name}` });
    });

    app.post('/auth/logout', async (request, reply) => {
        const { [Cookies.session]: username } = request.cookies;

        if (username) {
            delete sessions[username];
        }
        return reply.clearCookie(Cookies.session).redirect('/refresh-page');
    });

    app.post('/auth/change-password', {
        schema: {
            body: {
                type: 'object',
                required: ['newPassword'],
                properties: {
                    newPassword: { type: 'string' }
                }
            }
        }
    }, async (request: FastifyRequest<{ Body: { newPassword: string } }>, reply) => {
        const config = app.getEnvs<Envs>();

        const { [Cookies.session]: sessionId } = request.cookies;
        const userToken = sessionId ? sessions[sessionId] : null;
        if (!userToken) {
            return reply.status(401).send({ success: false, error: 'No session, please login' });
        }
        const tokenInfo = await verifyJwt(userToken.id_token, config);
        const passwordBody = {
            password: request.body.newPassword,
            connection: config.auth0ConnectionDb,
        }

        const tokenBody = {
            grant_type: 'client_credentials',
            client_id: config.auth0ClientId,
            client_secret: config.auth0ClientSecret,
            audience: `https://${config.auth0Domain}/api/v2/`
        }

        const tokenResponse = await fetch(`https://${config.auth0Domain}/oauth/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(tokenBody)
        });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok) {
            return reply.status(400).send({ success: false, error: tokenData });
        }
        const accessToken = tokenData.access_token;


        const response = await fetch(`https://${config.auth0Domain}/api/v2/users/${tokenInfo.sub}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`
            },
            body: JSON.stringify(passwordBody)
        });

        const text = await response.text();
        if (!response.ok) {
            return reply.status(400).send({ success: false, error: text });
        }

        return reply.send({ success: true, data: text });
    });
});


export const authGrandTypeRoute: FastifyPluginAsync = fp(async (app) => {
    const sessions: Partial<Record<string, { state: string, token?: null } | { state?: null, token: TokenResponse }>> = {};

    app.post('/auth/grant/login', async (request, reply) => {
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

        const sessionId = `state-${state}`;
        sessions[sessionId] = { state, token: null };

        return reply
            .setCookie(Cookies.grantTypeSession, sessionId, { path: "/auth/login/redirect", httpOnly: true, sameSite: "lax" })
            .redirect(authorizeUrl);
    });

    app.get('/auth/login/redirect', async (request, reply) => {
        const config = app.getEnvs<Envs>();
        const { code, state } = request.query as { code?: string, state?: string };
        if (!code?.length || !state?.length) {
            return reply.status(400).send({ success: false, error: 'Fatal: no code or state provided' });
        }

        // const { [Cookies.grantTypeSession]: sessionIdFromCookie } = request.cookies;
        const sessionId = `state-${state}`;
        const session = sessions[sessionId];
        if (!session) {
            return reply.status(400).send({ success: false, error: 'No session, please try to login again' });
        }

        if (state !== session.state) {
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

        const data = await response.json();
        if (!response.ok) {
            return reply.status(400).send({ success: false, error: data });
        }

        const newSession = genSessionId();
        sessions[newSession] = {
            token: data,
        };
        return reply
            .setCookie(Cookies.grantTypeSession, newSession, { path: "/", httpOnly: true, sameSite: true })
            .redirect("/refresh-page");
    });

    app.post('/auth/grant/logout', async (request, reply) => {
        const { [Cookies.grantTypeSession]: sessionId } = request.cookies;

        if (sessionId) {
            delete sessions[sessionId];
        }
        return reply.clearCookie(Cookies.grantTypeSession).redirect('/refresh-page');
    });

    app.post('/auth/grant/change-password-email', async (request: FastifyRequest<{ Body: { newPassword: undefined } }>, reply) => {
        const config = app.getEnvs<Envs>();

        const { [Cookies.grantTypeSession]: sessionId } = request.cookies;
        const token = sessionId ? sessions[sessionId]?.token : null;
        if (!token) {
            return reply.status(401).send({ success: false, error: 'No session, please login' });
        }

        const tokenInfo = await verifyJwt(token.id_token, config);
        const data = {
            client_id: config.auth0ClientId,
            email: tokenInfo.email,
            connection: config.auth0ConnectionDb,
        }

        const response = await fetch(`https://${config.auth0Domain}/dbconnections/change_password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data)
        });

        const text = await response.text();
        if (!response.ok) {
            return reply.status(400).send({ success: false, error: text });
        }

        return reply.send({ success: true, data: text });
    });
});
