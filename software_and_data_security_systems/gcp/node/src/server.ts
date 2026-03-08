import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { ClientConfig, createFetchTransfer } from './fetch';
import {
    assertThat,
    getHostName,
    getNeighbourHosts,
    getNodeName,
    getPort,
    getRootCaCert,
    isRunningInDocker,
    MessageConsumer,
    SECRETS_PATH,
    verifyCertificateSafe,
} from './helpers';
import { wrapMessage } from './protocol/data_handler';
import {
    ClientMessages,
    MessageReceived,
    ProtocolMessage,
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
    const IS_IN_DOCKER = isRunningInDocker();

    const config = {
        PORT,
        NODE_NAME,
        PRIVATE_KEY,
        CERTIFICATE,
        ROOT_CA,
        NEIGHBOURS,
        HOSTNAME,
        IS_IN_DOCKER,
    } as const;
    console.dir(config);
    return config;
};

const main = async () => {
    const config = await getConfig();
    const getFetchConfig = ({ node }: { node: string }) => {
        const res: ClientConfig = {
            PORT: config.PORT,
            ROOT_CA: config.ROOT_CA,
            NODE: config.NODE_NAME,
            SERVER_NODE: node,
            IS_IN_DOCKER: config.IS_IN_DOCKER,
            NEIGHBOURS: config.NEIGHBOURS,
        };
        return res;
    };

    const server = net.createServer((socket) => {
        console.log(
            'New client connected:',
            socket.remoteAddress,
            socket.remotePort,
        );

        const messageConsumer = new MessageConsumer();

        let fileSize = 0;
        let firstChunk = '';

        const handshakeHandler = new Protocol.ServerHandShakeHandler({
            privateKey: config.PRIVATE_KEY,
            certificate: config.CERTIFICATE,
            handleRequest: async (a) => {
                switch (a.action) {
                    case 'echo':
                        return {
                            echoedMessage: `node_${config.HOSTNAME}: ${a.message}`,
                        };
                    case 'certificate':
                        const valid = await verifyCertificateSafe({
                            certificatePem: a.certificate,
                            host: a.host,
                            rootCaPem: config.ROOT_CA,
                        });
                        return { valid };
                    case 'broadcast':
                        return {
                            success: true,
                            node: `node_${config.HOSTNAME} broadcasted: ${a.message}`,
                        };
                    case 'file':
                        console.log(
                            `File(${path.basename(a.filePath)}: ${a.chunkIndex})`,
                            a.chunkContent,
                        );
                        if (a.chunkIndex === 0) {
                            firstChunk = a.chunkContent;
                        }
                        fileSize += a.chunkContent.length;
                        return {
                            fileFirstChars: firstChunk.slice(0, 10),
                            fileSize: fileSize,
                        };
                }
            },
        });

        const fetchTransfers = new Map<
            string,
            ReturnType<typeof createFetchTransfer>
        >();

        const handleTransfer = async (msg: ProtocolMessage) => {
            const route = msg.route;
            const currentNode = route.findIndex((v) => v === config.NODE_NAME);
            const nextNode = route[currentNode + 1];

            console.log(
                `Forwarding message ${msg.id} to next node: ${nextNode}`,
            );

            assertThat(nextNode, 'Next node in route is undefined');
            if (!fetchTransfers.has(nextNode)) {
                const fetchConfig = getFetchConfig({ node: nextNode });
                const fetchTransfer = createFetchTransfer({
                    config: fetchConfig,
                });
                fetchTransfers.set(nextNode, fetchTransfer);
            }

            const response = await fetchTransfers.get(nextNode)!({
                route,
                id: msg.id,
                data: msg.data,
            });

            socket.write(wrapMessage(response));
        };

        const handler = new Protocol.DataHandler(
            async (messageBuffer: Buffer) => {
                const message = messageBuffer.toString();
                const msg = JSON.parse(message) as ProtocolMessage<
                    ClientMessages | MessageReceived
                >;

                const isFinalRecipient = msg.route.at(-1) === config.NODE_NAME;
                if (!isFinalRecipient) {
                    await handleTransfer(msg);
                    return;
                }

                if (msg.data.type === 'received') {
                    console.log(`Handling received message ${msg.id}`);
                    messageConsumer.consume({
                        messageId: msg.data.messageId,
                        response: null, // Not implemented for server
                        type: 'received',
                    });
                    return;
                }

                const result = await handshakeHandler.handleMessage(msg.data);
                if (!result || result.type === 'response') {
                    console.log(`Handling message ${msg.id} completed`);
                    const echo: MessageReceived<unknown> = {
                        type: 'received',
                        messageId: msg.id,
                        response: result,
                    };
                    socket.write(
                        Protocol.createMessage(echo, msg.route.toReversed())
                            .msg,
                    );
                } else {
                    socket.write(
                        Protocol.createMessage(result, msg.route.toReversed())
                            .msg,
                    );
                }
            },
        );

        socket.on('data', (data) => {
            handler.appendData(data);
        });

        socket.on('error', (err) => {
            console.error('Socket error:', err);
            const msg = Protocol.createMessage(
                {
                    error: `Error processing data ${err.message}`,
                },
                [],
            ).msg;
            socket.write(msg);
        });
    });

    console.log(`Server is listening on port ${config.PORT}`);
    server.listen(config.PORT);
};

main();
