import crypto from 'node:crypto';
import {
    assertThat,
    createCypheredRequest,
    genSessionKey,
    Message,
    Premaster,
    READY_MESSAGE,
    verifyCertificate,
} from '../helpers';
import {
    ClientDataMessages,
    ClientMessages,
    CMessagePremaster,
    CMessageReady,
    MessageRequest,
    MessageResponse,
    ServerMessages,
} from './messages';

export class ClientHandShakeHandler {
    private readonly writeMessage: (data: ClientMessages) => Promise<void>;
    private readonly onReady: (
        createMessage: (msg: ClientDataMessages['request']) => MessageRequest,
    ) => void;
    private readonly rootCa: string;
    private readonly serverHost: string;
    private state: 'initiate_handshake' | 'ready' | 'ready_complete';

    private clientRandom: string | null = null;
    private serverRandom: string | null = null;
    private sslCertificate: string | null = null;
    private sessionSecret: ArrayBuffer | null = null;

    constructor(opts: {
        writeMessage: typeof ClientHandShakeHandler.prototype.writeMessage;
        onReady: typeof ClientHandShakeHandler.prototype.onReady;
        rootCa: string;
        serverHost: string;
    }) {
        this.state = 'initiate_handshake';
        this.writeMessage = opts.writeMessage;
        this.onReady = opts.onReady;
        this.rootCa = opts.rootCa;
        this.serverHost = opts.serverHost;
    }

    async handleMessage(message: ServerMessages) {
        const { state } = this;
        const handlers: Record<
            typeof state,
            (message: ServerMessages) => Promise<void> | void
        > = {
            initiate_handshake: this.handleInitiateHandShake.bind(this),
            ready: this.handleReady.bind(this),
            ready_complete: this.handleReadyComplete.bind(this),
        };
        const handler = handlers[state];
        return await handler(message);
    }

    handleResponse(response: MessageResponse | undefined) {
        const { state } = this;
        if (state !== 'ready_complete' || !response) {
            return;
        }
        const payload = Message.decrypt({
            message: response.payload,
            sessionKey: this.getSessionKey(),
        });
        const res = JSON.parse(payload) as ClientDataMessages['response'];
        return res;
    }

    async initiateHandShake() {
        const clientRandom = crypto.randomBytes(256).toString('hex');
        this.clientRandom = clientRandom;

        await this.writeMessage({
            type: 'initial_handshake',
            random: clientRandom,
        });
    }

    private async handleInitiateHandShake(message: ServerMessages) {
        assertThat(
            message.type === 'initial_handshake',
            `Expected initial_handshake message`,
        );

        const { random, sslCertificate } = message;

        this.serverRandom = random;

        verifyCertificate({
            certificatePem: sslCertificate,
            rootCaPem: this.rootCa,
            host: this.serverHost,
        });
        this.sslCertificate = sslCertificate;

        const { encrypted: premaster, decrypted: premasterSecret } =
            Premaster.encrypt({ sslCertificate });
        const premasterMsg: CMessagePremaster = {
            type: 'premaster',
            premaster,
        };

        this.writeMessage(premasterMsg);

        const key = await genSessionKey({
            premasterSecret,
            clientRandom: this.getClientRandom(),
            serverRandom: this.getServerRandom(),
        });
        console.log(
            `Session key established ${Buffer.from(key).toString('hex')}`,
        );
        this.sessionSecret = key;

        this.state = 'ready';
        const readyMsg: CMessageReady = {
            type: 'ready',
            payload: Message.encrypt({
                sessionKey: Buffer.from(new Uint8Array(this.getSessionKey())),
                message: READY_MESSAGE,
            }),
        };
        await this.writeMessage(readyMsg);
    }

    private handleReady(message: ServerMessages) {
        assertThat(message.type === 'ready', `Expected ready message`);

        const payload = Message.decrypt({
            message: message.payload,
            sessionKey: this.getSessionKey(),
        });
        assertThat(payload === READY_MESSAGE, `Expected ready payload message`);

        this.state = 'ready_complete';

        this.onReady((msg) => createCypheredRequest(this.getSessionKey(), msg));
    }

    private handleReadyComplete(message: ServerMessages) {
        // No-op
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
