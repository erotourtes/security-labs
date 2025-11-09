import crypto from 'node:crypto';
import {
    assertThat,
    createCypheredResponse,
    genSessionKey,
    Message,
    Premaster,
    READY_MESSAGE,
} from '../helpers';
import {
    ClientDataMessages,
    ClientMessages,
    ServerMessages,
    SMessageReady,
} from './messages';

export class ServerHandShakeHandler {
    private readonly writeMessage: (data: ServerMessages) => Promise<void>;
    private readonly handleRequest: <T extends ClientDataMessages>(
        reqeust: ClientDataMessages['request'],
    ) => Promise<T['response']>;
    private readonly privateKey: string;
    private readonly certificate: string;

    private state:
        | 'initial_handshake'
        | 'premaster_secret'
        | 'ready'
        | 'ready_complete';

    private clientRandom: string | null = null;
    private serverRandom: string | null = null;
    private sessionSecret: ArrayBuffer | null = null;

    constructor(opts: {
        writeMessage: typeof ServerHandShakeHandler.prototype.writeMessage;
        handleRequest: typeof ServerHandShakeHandler.prototype.handleRequest;
        privateKey: string;
        certificate: string;
    }) {
        this.state = 'initial_handshake';
        this.writeMessage = opts.writeMessage;
        this.handleRequest = opts.handleRequest;
        this.privateKey = opts.privateKey;
        this.certificate = opts.certificate;
    }

    async handleMessage(message: ClientMessages) {
        const { state } = this;
        const handlers: Record<
            typeof state,
            (message: ClientMessages) => Promise<unknown>
        > = {
            initial_handshake: this.handleInitialHandShake.bind(this),
            premaster_secret: this.handlePremasterSecret.bind(this),
            ready: this.handleReady.bind(this),
            ready_complete: this.handleReadyComplete.bind(this),
        };
        const handler = handlers[state];
        return await handler(message);
    }

    private async handleInitialHandShake(message: ClientMessages) {
        assertThat(
            message.type === 'initial_handshake',
            `Expected initial_handshake message`,
        );

        const clientRandom = message.random;
        this.clientRandom = clientRandom;

        const serverRandom = crypto.randomBytes(256).toString('hex');
        this.serverRandom = serverRandom;
        this.state = 'premaster_secret';

        await this.writeMessage({
            type: 'initial_handshake',
            random: serverRandom,
            sslCertificate: this.certificate,
        });
    }

    private async handlePremasterSecret(message: ClientMessages) {
        assertThat(message.type === 'premaster', `Expected premaster message`);

        const premaster = Premaster.decrypt({
            premaster: message.premaster,
            privateKey: this.privateKey,
        });

        const key = await genSessionKey({
            premasterSecret: premaster,
            clientRandom: this.getClientRandom(),
            serverRandom: this.getServerRandom(),
        });
        console.log(
            `Session key established ${Buffer.from(key).toString('hex')}`,
        );
        this.sessionSecret = key;
        this.state = 'ready';

        const readyMsg: SMessageReady = {
            type: 'ready',
            payload: Message.encrypt({
                sessionKey: Buffer.from(new Uint8Array(this.getSessionKey())),
                message: READY_MESSAGE,
            }),
        };
        await this.writeMessage(readyMsg);
    }

    private async handleReady(message: ClientMessages) {
        assertThat(message.type === 'ready', `Expected ready message`);

        const payload = Message.decrypt({
            message: message.payload,
            sessionKey: this.getSessionKey(),
        });
        assertThat(payload === READY_MESSAGE, `Expected ready payload message`);

        this.state = 'ready_complete';
    }

    private async handleReadyComplete(request: ClientMessages) {
        assertThat(
            request.type === 'data',
            `Expected data message in ready_complete state`,
        );
        const decyphered = Message.decrypt({
            message: request.payload,
            sessionKey: this.getSessionKey(),
        });
        const response = await this.handleRequest(JSON.parse(decyphered));
        const cypheredMessage = createCypheredResponse(
            this.getSessionKey(),
            response,
        );
        return cypheredMessage;
    }

    private getClientRandom(): string {
        const random = this.clientRandom;
        assertThat(random);
        return random;
    }

    private getServerRandom(): string {
        const random = this.serverRandom;
        assertThat(random);
        return random;
    }

    private getSessionKey(): NonNullable<typeof this.sessionSecret> {
        const key = this.sessionSecret;
        assertThat(key);
        return key;
    }
}
