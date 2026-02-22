import AsyncLock from 'async-lock';
import net from 'node:net';
import { EventEmitter } from 'node:stream';
import { assertThat, MessageConsumer, sleep } from './helpers';
import { wrapMessage } from './protocol/data_handler';
import {
    ClientDataMessages,
    ClientMessages,
    MessageReceived,
    MessageRequest,
    MessageResponse,
    ProtocolMessage,
    ServerMessages,
} from './protocol/messages';
import { Protocol } from './protocol/protocol';
import { createMap } from './routes/routes';

export type ClientConfig = {
    readonly PORT: number;
    readonly ROOT_CA: string;
    readonly SERVER_NODE: string;
    readonly NODE: string;
    readonly IS_IN_DOCKER: boolean;
    readonly NEIGHBOURS: string;
};

export const fetch = async <T extends ClientDataMessages>(
    config: ClientConfig,
    request: T['request'],
): Promise<T['response']> => {
    const messageConsumer = new MessageConsumer();
    const fetchPromise = Promise.withResolvers<T['response']>();
    const routeMap = createMap(config.NEIGHBOURS);

    const route = routeMap.findRoute(config.NODE, config.SERVER_NODE);
    assertThat(
        route && route.length >= 2,
        `No route found from ${config.NODE} to ${config.SERVER_NODE}`,
    );

    const server = net.connect(
        {
            port: config.PORT,
            host: config.IS_IN_DOCKER ? `${route[1]}.local` : 'localhost',
        },
        async () => {
            await handshakeHandler.initiateHandShake();
        },
    );

    const slowConnectionLock = new AsyncLock();
    const SIMULATE_SLOW_CONNECTION = false;
    const writeHandler = async <TRes, T extends ClientMessages>(message: T) => {
        const { msg, id } = Protocol.createMessage(message, route);
        const promise = messageConsumer.waitForConsumed<TRes>(id);

        if (SIMULATE_SLOW_CONNECTION) {
            await slowConnectionLock.acquire('writeHandler', async () => {
                const CHUNK_SIZE = 10;
                let start = 0;
                while (start < msg.length) {
                    const end = Math.min(start + CHUNK_SIZE, msg.length);
                    const chunk = msg.subarray(start, end);
                    await sleep({ ms: 50 }); // SLow connection
                    server.write(chunk);
                    start = end;
                }
            });
        } else {
            server.write(msg);
        }

        const response = await promise;
        return response;
    };

    const writeWithResponse = async <
        TRequest extends ClientDataMessages,
    >(params: {
        request: TRequest['request'];
        cypherMessage: (msg: TRequest['request']) => MessageRequest;
    }) => {
        const result = await writeHandler<TRequest['response'], MessageRequest>(
            params.cypherMessage(params.request),
        );
        return result;
    };

    const handshakeHandler = new Protocol.ClientHandShakeHandler({
        rootCa: config.ROOT_CA,
        serverHost: `${config.SERVER_NODE}.local`,
        writeMessage: async (message) => {
            const res = await writeHandler(message);
            console.log(`Response:\n\n${JSON.stringify(res, null, 2)}\n`);
        },
        onReady: async (cypherMessage) => {
            const result = await writeWithResponse<T>({
                cypherMessage,
                request,
            });
            fetchPromise.resolve(result);

            server.end();
        },
    });

    server.on('error', (err) => {
        console.error('Connection error:', err);
        fetchPromise.reject(err);
    });

    const dataHandler = new Protocol.DataHandler(async (messageBuffer) => {
        const message = messageBuffer.toString();
        const msg = JSON.parse(message) as ProtocolMessage<
            ServerMessages | MessageReceived<MessageResponse | void>
        >;

        if (msg.data.type == 'received') {
            const handleResponse = handshakeHandler.handleResponse(
                msg.data.response ?? undefined,
            );
            messageConsumer.consume({
                messageId: msg.data.messageId,
                response: handleResponse,
                type: 'received',
            });
            return;
        }

        const result = await handshakeHandler.handleMessage(msg.data);
        const echo: MessageReceived = {
            type: 'received',
            messageId: msg.id,
            response: result,
        };
        server.write(Protocol.createMessage(echo, msg.route).msg);
    });

    server.on('data', (data) => {
        dataHandler.appendData(data);
    });

    return await fetchPromise.promise;
};

export const createFetchTransfer = ({ config }: { config: ClientConfig }) => {
    const readyPromise = Promise.withResolvers<void>();
    const server = net.connect(
        {
            port: config.PORT,
            host: config.IS_IN_DOCKER
                ? `${config.SERVER_NODE}.local`
                : 'localhost',
        },
        async () => {
            readyPromise.resolve();
        },
    );

    const emitter = new EventEmitter();
    const dataHandler = new Protocol.DataHandler(async (messageBuffer) => {
        const message = messageBuffer.toString();
        const msg = JSON.parse(message) as ProtocolMessage<
            MessageReceived<unknown>
        >;

        console.log('Fetched transfer response:\n', msg.data);
        emitter.emit('message', msg);
    });

    server.on('data', (data) => {
        dataHandler.appendData(data);
    });

    const lock = new AsyncLock();

    const fetchTransfer = async (
        request: ProtocolMessage,
    ): Promise<ProtocolMessage> => {
        await readyPromise.promise;

        const fetchPromise = Promise.withResolvers<ProtocolMessage>();
        server.write(wrapMessage(request));
        server.once('error', (err) => {
            console.error('Connection error:', err);
            fetchPromise.reject(err);
        });
        emitter.once('message', (message) => {
            fetchPromise.resolve(message);
        });

        return await fetchPromise.promise;
    };

    return async (request: ProtocolMessage) =>
        lock.acquire('fetchTransfer', () => fetchTransfer(request));
};
