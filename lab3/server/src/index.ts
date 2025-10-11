import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify from 'fastify';
import { jwt } from './auth/jwt';
import { Envs, registerEnvsPlugin } from './registerEnvs';
import { authGrandTypeRoute, authRoute } from './routes/auth';
import { staticRoute } from './routes/static';

const app = Fastify({
    logger: true
})

const startServer = async () => {
    try {
        await app
            .register(formbody)
            .register(cookie)
            .register(registerEnvsPlugin)
        
        const envs = app.getEnvs<Envs>()
        jwt.setClient(envs);

        await app
            .register(staticRoute)
            .register(authRoute)
            .register(authGrandTypeRoute)

        await app.listen({ port: envs.port, host: envs.host })
    } catch (err) {
        app.log.error(err)
        process.exit(1)
    }
}

startServer()
