import net from 'node:net';
import { getPort, MessageConsumer } from './helpers';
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

const Config = {
    PORT: getPort(),
};

const main = async () => {
    const messageConsumer = new MessageConsumer();

    const server = net.connect({ port: Config.PORT }, async () => {
        await handshakeHandler.initiateHandShake();
    });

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
        writeMessage: async (message) => {
            const res = await writeHandler(message);
            console.log(`Response:\n\n${JSON.stringify(res, null, 2)}\n`);
        },
        onReady: async (cypherMessage) => {
            const result = await writeWithResponse({
                cypherMessage,
                request: {
                    action: 'echo',
                    message: 'Hello, secure server!',
                },
            });
            console.log(result.echoedMessage);
            console.log(
                `Echo response from server:\n\n${JSON.stringify(result, null, 2)}\n`,
            );
        },
    });

    server.on('error', (err) => {
        console.error('Connection error:', err);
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
};

main();
