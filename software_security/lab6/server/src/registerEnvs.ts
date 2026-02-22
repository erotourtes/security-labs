import env from '@fastify/env';
import { FastifyPluginAsync } from "fastify";
import fp from 'fastify-plugin';
import * as path from 'node:path';

export type Envs = {
    port: number,
    host: string,

    auth0ClientId: string,
    auth0Domain: string,
    auth0ClientSecret: string,
    auth0ConnectionDb: string,

    jwtSecret: string,
}

export const registerEnvsPlugin: FastifyPluginAsync = fp(async (app, opts) => {
    await app.register(env, {
        confKey: "config",
        dotenv: {
            path: path.join(__dirname, '../.env.ignore'),
            debug: true,
        },
        schema: {
            type: 'object',
            required: [
                'auth0ClientId',
                'auth0Domain',
                'auth0ClientSecret',
                'auth0ConnectionDb',
                'jwtSecret',
            ] satisfies (keyof Envs)[],
            properties: {
                port: { type: 'number', default: 3000 },
                host: { type: 'string', default: 'localhost' },

                auth0ClientId: { type: 'string' },
                auth0Domain: { type: 'string' },
                auth0ClientSecret: { type: 'string' },
                auth0ConnectionDb: { type: 'string' },

                jwtSecret: { type: 'string' },
            } satisfies Record<keyof Envs, unknown>,
        }
    })
})
