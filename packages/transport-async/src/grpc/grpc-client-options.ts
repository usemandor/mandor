import type { WsClientOptions } from '../client/dial-options-of.js';
import type { GrpcDialSettings } from './grpc-settings.js';

/** What a gRPC connection takes of the options of any socket, and its own. */
export type GrpcClientOptions = Pick<
    WsClientOptions,
    'handshakeTimeoutMs' | 'headers' | 'maximumPayloadBytes' | 'proxy' | 'tls' | 'verifyCertificate'
> & { settings?: GrpcDialSettings | undefined };
