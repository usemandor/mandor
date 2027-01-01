import type {
    handleBidiStreamingCall,
    handleUnaryCall,
    UntypedServiceImplementation,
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
