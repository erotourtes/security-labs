import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
    ClientDataMessages,
    MessageReceived,
    MessageRequest,
    MessageResponse,
} from './protocol/messages';

export const getPort = (): number => {
    const port = process.env['PORT'] ? parseInt(process.env['PORT'], 10) : 8080;
    return port;
};

export const isRunningInDocker = (): boolean => {
    const isDocker = process.env['DOCKER'] === 'true';
    return isDocker;
};

export const getNeighbourHosts = (): string => {
    const neighbours = process.env['NEIGHBOURS'];
    assertThat(neighbours, 'NEIGHBOURS environment variable is not set');
    return neighbours;
};

export const getHostName = (): string => {
    const hostName = isRunningInDocker()
        ? process.env['HOSTNAME']
        : 'localhost';
    assertThat(hostName, 'HOSTNAME environment variable is not set');
    return hostName;
};

export const getNodeName = (): string => {
    return process.env['NODE_NAME'] || 'b';
};

export const SECRETS_PATH = path.join(__dirname, '../../secrets');

export const getRootCaCert = async (): Promise<string> => {
    const CA_NODE = 'a';
    const ROOT_CERT = 'rootCA.crt';
    const keysPath = path.join(SECRETS_PATH, `node_${CA_NODE}`);
    const certificatePath = path.join(keysPath, `${ROOT_CERT}`);
    const certificate = await fs.readFile(certificatePath, 'utf-8');
    return certificate;
};

export function assertThat(
    condition: any,
    message: string = 'Assertion failed',
): asserts condition {
    if (!condition) {
        throw new Error(message);
    }
}

export class MessageConsumer {
    private messages: Partial<
        Record<string, ReturnType<typeof Promise.withResolvers<unknown>>>
    > = {};

    consume({ messageId: id, response }: MessageReceived<unknown>) {
        this.messages[id]?.resolve(response);
        delete this.messages[id];
    }

    async waitForConsumed<T>(id: string) {
        if (!this.messages[id]) {
            this.messages[id] = Promise.withResolvers<unknown>();
        }
        return (await this.messages[id]?.promise) as T;
    }
}

export const Premaster = {
    encrypt: ({ sslCertificate }: { sslCertificate: string }) => {
        const publiceKey = crypto.createPublicKey(sslCertificate);
        const premasterSecret = crypto.randomBytes(128);
        const encryptedPremaster = crypto.publicEncrypt(
            {
                key: publiceKey,
                padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: 'sha256',
            },
            premasterSecret,
        );
        return {
            encrypted: encryptedPremaster.toString('base64'),
            decrypted: premasterSecret.toString('hex'),
        };
    },
    decrypt: ({
        premaster,
        privateKey,
    }: {
        premaster: string;
        privateKey: string;
    }) => {
        const premasterEncrypted = Buffer.from(premaster, 'base64');
        const decrypted = crypto.privateDecrypt(
            {
                key: privateKey,
                padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: 'sha256',
            },
            premasterEncrypted,
        );

        return decrypted.toString('hex');
    },
};

export const genSessionKey = async ({
    premasterSecret,
    clientRandom,
    serverRandom,
}: {
    premasterSecret: string;
    clientRandom: string;
    serverRandom: string;
}) => {
    const salt = Buffer.concat([
        Buffer.from(clientRandom, 'hex'),
        Buffer.from(serverRandom, 'hex'),
    ]);
    const infoLabel = 'tls13 derived';
    const len = 32;

    const { reject, resolve, promise } = Promise.withResolvers<ArrayBuffer>();
    crypto.hkdf(
        'sha256',
        premasterSecret,
        salt,
        Buffer.from(infoLabel),
        len,
        (err, derivedKey) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(derivedKey);
        },
    );
    const result = await promise;
    return result;
};

export const Message = {
    encrypt: ({
        message,
        sessionKey,
    }: {
        message: string;
        sessionKey: Buffer;
    }) => {
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', sessionKey, iv);

        const encrypted = Buffer.concat([
            cipher.update(message, 'utf8'),
            cipher.final(),
        ]);

        // Get authentication tag (used to verify integrity)
        const authTag = cipher.getAuthTag();

        // Combine into one message: iv + tag + ciphertext
        return Buffer.concat([iv, authTag, encrypted]).toString('base64');
    },
    decrypt: ({
        sessionKey,
        message,
    }: {
        sessionKey: ArrayBuffer;
        message: string;
    }) => {
        const data = Buffer.from(message, 'base64');

        // Extract parts
        const iv = data.subarray(0, 12);
        const authTag = data.subarray(12, 28); // 16 bytes tag
        const ciphertext = data.subarray(28);

        // Create decipher
        const key = Buffer.from(new Uint8Array(sessionKey));
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(authTag);

        // Decrypt
        const decrypted = Buffer.concat([
            decipher.update(ciphertext),
            decipher.final(),
        ]);

        return decrypted.toString('utf8');
    },
};

export const createCypheredRequest = (
    key: ArrayBuffer,
    msg: ClientDataMessages['request'],
): MessageRequest => {
    const message = JSON.stringify(msg);
    const sessionKey = Buffer.from(new Uint8Array(key));
    const encrypted = Message.encrypt({
        message,
        sessionKey,
    });
    const request: MessageRequest = {
        type: 'data',
        payload: encrypted,
    };
    return request;
};

export const createCypheredResponse = (
    key: ArrayBuffer,
    msg: ClientDataMessages['response'],
): MessageResponse => {
    const message = JSON.stringify(msg);
    const sessionKey = Buffer.from(new Uint8Array(key));
    const encrypted = Message.encrypt({
        message,
        sessionKey,
    });
    const response: MessageResponse = {
        type: 'response',
        payload: encrypted,
    };
    return response;
};

export const READY_MESSAGE = 'ready';

export const verifyCertificate = ({
    certificatePem,
    rootCaPem,
    host,
}: {
    certificatePem: string;
    rootCaPem: string;
    host: string;
}) => {
    const now = new Date();

    const rootCert = new crypto.X509Certificate(rootCaPem);
    assertThat(new Date(rootCert.validFrom) <= now, 'Root CA not yet valid');
    assertThat(new Date(rootCert.validTo) >= now, 'Root CA expired');

    const serverCert = new crypto.X509Certificate(certificatePem);
    assertThat(
        new Date(serverCert.validFrom) <= now,
        'Certificate not yet valid',
    );
    assertThat(new Date(serverCert.validTo) >= now, 'Certificate expired');

    const isMatching = serverCert.checkHost(host);
    assertThat(isMatching, 'Certificate host mismatch');

    const isSigned = serverCert.verify(rootCert.publicKey);
    assertThat(isSigned, 'Certificate signature invalid');
};

export const verifyCertificateSafe = ({
    certificatePem,
    rootCaPem,
    host,
}: {
    certificatePem: string;
    rootCaPem: string;
    host: string;
}): boolean => {
    try {
        verifyCertificate({ certificatePem, rootCaPem, host });
        return true;
    } catch (_) {
        return false;
    }
};

export const sleep = ({ ms }: { ms: number }) => {
    return new Promise((resolve) => setTimeout(resolve, ms));
};
