import {
    type handleBidiStreamingCall,
    type handleUnaryCall,
    status,
    type UntypedServiceImplementation,
} from '@grpc/grpc-js';

import type { Msg } from './echo-contract.js';

const unary: handleUnaryCall<Msg, Msg> = (call, done) => {
    done(null, call.request);
};

const chat: handleBidiStreamingCall<Msg, Msg> = (call) => {
    call.on('error', () => undefined);
    call.on('data', (message: Msg) => {
        call.write(message);
    });
    call.on('end', () => {
        call.end();
    });
};

/** A server that gives back what it is sent. */
export const ECHOING: UntypedServiceImplementation = { Unary: unary, Chat: chat };

/** A unary method that answers with a status other than OK. */
export const refusing: handleUnaryCall<Msg, Msg> = (_call, done) => {
    done({ code: status.PERMISSION_DENIED, details: 'not yours' }, null);
};
