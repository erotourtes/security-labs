import { ClientConfig, fetch } from './fetch';
import {
    getHostName,
    getNeighbourHosts,
    getNodeName,
    getPort,
    getRootCaCert,
    isRunningInDocker,
} from './helpers';
import { ClientDataMessageEcho } from './protocol/messages';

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
    const response = await fetch<ClientDataMessageEcho>(config, {
        action: 'echo',
        message: 'Hello from fetch client!',
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    console.log('-'.repeat(50), '\nReceived response from server:', response);
};

main();
