import { FastifyPluginAsync } from "fastify";
import fp from 'fastify-plugin';
import { createReadStream } from 'node:fs';
import * as path from 'node:path';

const staticFolder = path.join(__dirname, '../../web');

const loginHtml = path.join(staticFolder, 'login.html');
const indexHtml = path.join(staticFolder, 'index.html');

export const staticRoute: FastifyPluginAsync = fp(async (app) => {
    app.get('/', async (request, reply) => {
        const user = await request.getUser();
        const page = user.isOk() ? indexHtml : loginHtml;
        const stream = createReadStream(page);
        return reply.type('text/html').send(stream);
    });

    app.get('/refresh-page', async (request, reply) => {
        const page = `
        <html>
        <head>
            <meta http-equiv="refresh" content="0; url='/'" />
        </head>
        <script>
            window.location.href = "/";
        </script>
        </html>
        `;
        return reply.type('text/html').send(page);
    });
})
