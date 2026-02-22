import fp from 'fastify-plugin';
import { preHandlerMetaHookHandler } from 'fastify/types/hooks';
import { errAsync, ResultAsync } from 'neverthrow';
import { Envs } from '../../registerEnvs';
import { auth } from '../auth.service';
import { Cookies } from './constants';
import { toResultAsync } from './helpers';
import { IdToken, verifyAuth0JwtResult } from './verifyJwt';

declare module 'fastify' {
    interface FastifyRequest {
        getUser: () => ResultAsync<IdToken, Error>;
    }
}

export const authMiddleware = fp(async (app) => {
    app.decorateRequest("getUser", () => errAsync(new Error('Forbidden')));

    app.addHook('preHandler', async (request, reply) => {
        const { [Cookies.session]: token } = request.cookies;
        if (!token) {
            return;
        }
        const verify = async () => {
            const envs = request.getEnvs<Envs>();
            const result = await verifyAuth0JwtResult({ token, envs })
                .andTee(async (user) => {
                    await auth.refreshTokenIfNeeded({ app, user, });
                });
            return result;
        }
        request.getUser = toResultAsync(verify);
    });
});

export const requireAuth: preHandlerMetaHookHandler = async (request, reply) => {
    const user = await request.getUser();
    if (user.isErr()) {
        return reply
            .clearCookie(Cookies.session)
            .status(401)
            .send({ success: false, error: 'Unauthorized', details: user.error });
    }
    return;
}
