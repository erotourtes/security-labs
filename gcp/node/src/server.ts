import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {
    getHostName,
    getNeighbourHosts,
    getNodeName,
    getPort,
    getRootCaCert,
    MessageConsumer,
    SECRETS_PATH,
} from './helpers';
import {
    ClientMessages,
    MessageReceived,
    ProtocolMessage,
    ServerMessages,
} from './protocol/messages';
import { Protocol } from './protocol/protocol';

const getConfig = async () => {
    const PORT = getPort();
    const NODE_NAME = getNodeName();
    const keysPath = path.join(SECRETS_PATH, `node_${NODE_NAME}`);
    const privateKeyPath = path.join(keysPath, `${NODE_NAME}.key`);
    const certificatePath = path.join(keysPath, `${NODE_NAME}.crt`);
    const PRIVATE_KEY = await fs.readFile(privateKeyPath, 'utf-8');
    const CERTIFICATE = await fs.readFile(certificatePath, 'utf-8');
    const ROOT_CA = await getRootCaCert();
    const NEIGHBOURS = getNeighbourHosts();
    const HOSTNAME = getHostName();

    const config = {
        PORT,
        NODE_NAME,
        PRIVATE_KEY,
        CERTIFICATE,
        ROOT_CA,
        NEIGHBOURS,
        HOSTNAME,
    } as const;
    console.dir(config);
    return config;
};

const main = async () => {
    const config = await getConfig();

    const server = net.createServer((socket) => {
        console.log(
            'New client connected:',
            socket.remoteAddress,
            socket.remotePort,
        );

        const messageConsumer = new MessageConsumer();

        const handleWrite = async <T extends ServerMessages>(message: T) => {
            const { msg, id } = Protocol.createMessage(message);
            const promise = messageConsumer.waitForConsumed<null>(id);
            socket.write(msg);
            return await promise;
        };

        const handshakeHandler = new Protocol.ServerHandShakeHandler({
            privateKey: config.PRIVATE_KEY,
            certificate: config.CERTIFICATE,
            writeMessage: async (message) => {
                await handleWrite(message);
            },
            handleRequest: async (a) => {
                switch (a.action) {
                    case 'echo':
                        return {
                            echoedMessage: a.message,
                        };
                    default:
                        throw new Error(`Unknown action: ${(a as any).action}`);
                }
            },
        });

        const handler = new Protocol.DataHandler(
            async (messageBuffer: Buffer) => {
                const message = messageBuffer.toString();
                const msg = JSON.parse(message) as ProtocolMessage<
                    ClientMessages | MessageReceived
                >;

                if (msg.data.type == 'received') {
                    messageConsumer.consume({
                        messageId: msg.data.messageId,
                        response: null, // Not implemented for server
                        type: 'received',
                    });
                    return;
                }

                const result = await handshakeHandler.handleMessage(msg.data);
                const echo: MessageReceived<unknown> = {
                    type: 'received',
                    messageId: msg.id,
                    response: result,
                };
                socket.write(Protocol.createMessage(echo).msg);
            },
        );

        socket.on('data', (data) => {
            handler.appendData(data);
        });

        socket.on('error', (err) => {
            console.error('Socket error:', err);
            const msg = Protocol.createMessage({
                error: `Error processing data ${err.message}`,
            }).msg;
            socket.write(msg);
        });
    });

    console.log(`Server is listening on port ${config.PORT}`);
    server.listen(config.PORT);
};

main();
