import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify from 'fastify';
import { authRoute } from './auth/auth.controller';
import { authMiddleware } from './auth/helpers/auth.middleware';
import { jwt } from './auth/helpers/jwt';
import { Envs, registerEnvsPlugin } from './registerEnvs';
import { staticRoute } from './static.controller';

const app = Fastify({
    logger: true
})

const startServer = async () => {
    try {
        await app
            .register(formbody)
            .register(cookie)
            .register(registerEnvsPlugin)
            .register(authMiddleware)

        const envs = app.getEnvs<Envs>()
        jwt.setClient(envs);

        await app
            .register(staticRoute)
            .register(authRoute)

        await app.listen({ port: envs.port, host: envs.host })
    } catch (err) {
        app.log.error(err)
        process.exit(1)
    }
}

startServer()
