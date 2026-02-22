import { ClientHandShakeHandler } from './client';
import { createMessage, DataHandler } from './data_handler';
import { ServerHandShakeHandler } from './server';

export const Protocol = {
    createMessage,
    DataHandler,
    ServerHandShakeHandler,
    ClientHandShakeHandler,
};
