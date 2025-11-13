import { ClientConfig, fetch } from './fetch';
import {
    getNeighbourHosts,
    getNodeName,
    getPort,
    getRootCaCert,
    isRunningInDocker,
    sleep
} from './helpers';
import {
    ClientDataMessageEcho
} from './protocol/messages';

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
    const config = await getConfig();
    const responseEcho = await fetch<ClientDataMessageEcho>(config, {
        action: 'echo',
        message: 'Hello from fetch client!',
    });
    await sleep({ ms: 300 });
    console.log(
        '-'.repeat(50),
        '\nReceived response from server:',
        responseEcho,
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
