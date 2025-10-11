import { FastifyPluginAsync } from "fastify";
import fp from 'fastify-plugin';
import { createReadStream } from 'node:fs';
import * as path from 'node:path';
import { Cookies } from "../constants";

const staticFolder = path.join(__dirname, '../../../web');

const loginHtml = path.join(staticFolder, 'login.html');
const refreshHtml = path.join(staticFolder, 'index.html');
const changePasswordHtml = path.join(staticFolder, 'change_password.html');

export const staticRoute: FastifyPluginAsync = fp(async (app) => {
    app.get('/', async (request, reply) => {
        const { [Cookies.session]: session, [Cookies.grantTypeSession]: grantTypeSession } = request.cookies;
        const getPage = () => {
            if (session) {
                return refreshHtml;
            }
            if (grantTypeSession) {
                return changePasswordHtml;
            }
            return loginHtml;
        }
        const page = getPage();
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
