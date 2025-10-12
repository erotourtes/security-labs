import { FastifyPluginAsync, FastifyRequest } from "fastify";
import fp from 'fastify-plugin';
import { ResultAsync } from "neverthrow";
import { Envs } from "../registerEnvs";
import { auth } from "./auth.service";
import { requireAuth } from "./helpers/auth.middleware";
import { Cookies } from "./helpers/constants";
import { getAuthStorage } from "./helpers/storage";
import { IdToken, Token } from "./helpers/verifyJwt";

export const authRoute: FastifyPluginAsync = fp(async (app) => {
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

        const result = await auth.loginWithPassword({ app, data: { username, password } });
        if (result.isErr()) {
            return reply.status(401).send({ success: false, error: result.error.cause || 'Login failed' });
        }

        const data = result.value;

        const envs = request.getEnvs<Envs>();
        const encryptedJwtResult = await Token.encrypt({ token: data.id_token, envs });

        if (encryptedJwtResult.isErr()) {
            app.log.error('Failed to encrypt JWT');
            return reply.status(500).send({ success: false, error: 'Internal server error' });
        }

        const encryptedJwt = encryptedJwtResult.value;

        return reply
            .setCookie(Cookies.session, encryptedJwt, { path: "/", httpOnly: true, sameSite: true })
            .redirect('/refresh-page');
    });

    app.post('/auth/logout', {
        preHandler: requireAuth,
    }, async (request, reply) => {
        reply.clearCookie(Cookies.session);

        const clearSession = async (user: IdToken) => {
            const storage = getAuthStorage();
            await storage.clear(user.sub);
            return user;
        }

        const res = await request
            .getUser()
            .andThen(ResultAsync.fromThrowable(clearSession))
            .mapErr(e => new Error('Failed to clear session', { cause: e }))

        if (res.isErr()) {
            app.log.error('Failed to clear session');
        }

        return reply.redirect('/refresh-page');
    });

    app.get('/auth/me', { preHandler: requireAuth }, async (request, reply) => {
        const userResult = await request.getUser();
        if (userResult.isErr()) {
            return reply.status(401).send({ success: false, error: 'Unauthorized', details: userResult.error });
        }

        const user = userResult.value;
        return reply.send({ success: true, user: { name: user.name } });
    });

    app.post('/auth/register', {
        schema: {
            body: {
                type: 'object',
                required: ['email', 'password', 'name', 'username'],
                properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 6 },
                    name: { type: 'string', minLength: 1 },
                    username: { type: 'string', minLength: 1 },
                }
            }
        },
    }, async (request: FastifyRequest<{ Body: { email: string; password: string; name: string, username: string } }>, reply) => {
        const { email, password, name, username } = request.body;

        const result = await auth.registerUser({
            app, data: {
                email, password, name, username,
            }
        })

        if (result.isErr()) {
            return reply.status(400).send({ success: false, error: result.error || 'Registration failed' });
        }

        return reply.send({ success: true, message: 'User registered successfully' });
    });
});
