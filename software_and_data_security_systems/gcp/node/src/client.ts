import Utils from 'node:util';
import { ClientConfig, fetch } from './fetch';
import {
    assertThat,
    getNeighbourHosts,
    getNodeName,
    getPort,
    getRootCaCert,
    isRunningInDocker,
    sleep,
} from './helpers';
import { ClientDataMessages } from './protocol/messages';
import path from 'node:path';

const getConfig = async () => {
    const ROOT_CA = await getRootCaCert();
    const PORT = getPort();
    const IS_IN_DOCKER = isRunningInDocker();
    const NEIGHBOURS = getNeighbourHosts();
    const NODE = getNodeName();
    const config: ClientConfig = {
        PORT,
        ROOT_CA,
        SERVER_NODE: 'b',
        IS_IN_DOCKER,
        NEIGHBOURS,
        NODE,
    } as const;
    console.dir(config);
    return config;
};

const main = async () => {
    const { values } = Utils.parseArgs({
        options: {
            type: {
                type: 'string',
                short: 't',
                multiple: false,
                default: 'echo',
            },
        },
    });

    const sendType = values.type;
    assertThat(
        sendType === 'echo' || sendType === 'broadcast' || sendType === 'file',
        `Invalid type: ${sendType}`,
    );

    const config = await getConfig();
    const responseEcho = await fetch<ClientDataMessages>(
        config,
        sendType === 'file'
            ? {
                  action: 'file',
                  filePath: path.join(__dirname, 'fetch.js'),
                  // For simplicity, not to define another type
                  chunkIndex: 0,
                  chunkContent: '',
                  isFinalChunk: false,
              }
            : {
                  action: sendType === 'echo' ? 'echo' : 'broadcast',
                  message: 'Hello from fetch client!',
              },
    );
    await sleep({ ms: 300 });
    console.log(
        '-'.repeat(50),
        '\nReceived response from server:',
        JSON.stringify(responseEcho, null, 2),
    );

    // await sleep({ ms: 1000 });
    // const responseCertificate = await fetch<ClientDataMessageCertificate>(
    //     config,
    //     {
    //         action: 'certificate',
    //         certificate: `-----BEGIN INVALID CERTIFICATE----- MIIEFDCCAfygAwIBAgIUC6jpb+`,
    //         host: 'wrong.local',
    //     },
    // );
    // console.log(
    //     '-'.repeat(50),
    //     '\nReceived response from server:',
    //     responseCertificate,
    // );
};

main();
