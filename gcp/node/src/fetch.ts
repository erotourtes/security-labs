import net from 'node:net';
import { MessageConsumer } from './helpers';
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

export type ClientConfig = {
    readonly PORT: number;
    readonly ROOT_CA: string;
    readonly SERVER_HOST: string;
    readonly IS_IN_DOCKER: boolean;
};

export const fetch = async <T extends ClientDataMessages>(
    config: ClientConfig,
    request: T['request'],
): Promise<T['response']> => {
    const messageConsumer = new MessageConsumer();
    const fetchPromise = Promise.withResolvers<T['response']>();

    const server = net.connect(
        {
            port: config.PORT,
            host: config.IS_IN_DOCKER ? config.SERVER_HOST : 'localhost',
        },
        async () => {
            await handshakeHandler.initiateHandShake();
        },
    );

    const writeHandler = async <TRes, T extends ClientMessages>(message: T) => {
        const { msg, id } = Protocol.createMessage(message);
        const promise = messageConsumer.waitForConsumed<TRes>(id);
        server.write(msg);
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
        serverHost: config.SERVER_HOST,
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
        server.write(Protocol.createMessage(echo).msg);
    });

    server.on('data', (data) => {
        dataHandler.appendData(data);
    });

    return await fetchPromise.promise;
};
