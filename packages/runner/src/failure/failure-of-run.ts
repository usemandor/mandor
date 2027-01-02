import { failure, type Err, type ErrorCode } from '@mandor/ipc';
import { FormatError, FormatVersionError, IdError } from '@mandor/schema';
import {
    ClientCertificateError,
    ContractError,
    GrpcUrlError,
    MessageError,
    MetadataError,
} from '@mandor/grpc';
import { FileReadError, GrpcDefinitionMissingError } from '@mandor/store-fs';
import { UnsafeAuthorityError } from '@mandor/vars';

import { AuthTokenError } from '../auth/auth-token-error.js';
import { GrpcSendError } from '../grpc/grpc-send-error.js';
import { NetworkFileError } from '../network/network-file-error.js';
import { UnsupportedProxyError } from '../network/unsupported-proxy-error.js';

/** An error class a run reports with one code, whatever the instance says. */
type CodedBy = {
    error: abstract new (...args: never[]) => Error;
    code: ErrorCode;
};

/** What reading the work and reaching the network can throw, each class always the same refusal. */
const CODE_OF_CLASS: readonly CodedBy[] = [
    // A certificate the network settings name is gone: the settings say which, the log says where.
    { error: NetworkFileError, code: 'network-file' },
    // The system named a proxy no transport speaks: nothing went direct.
    { error: UnsupportedProxyError, code: 'network-proxy' },
    { error: FileReadError, code: 'fs-read' },
    // The file was written by a newer build: nothing here can read it, updating can.
    { error: FormatVersionError, code: 'format-newer' },
    // The domain refused what it was handed: a name, a shape, a variable in the host of a url.
    { error: IdError, code: 'bad-request' },
    { error: FormatError, code: 'bad-request' },
    { error: UnsafeAuthorityError, code: 'bad-request' },
    { error: ContractError, code: 'grpc-contract' },
    { error: MessageError, code: 'grpc-message' },
    { error: MetadataError, code: 'grpc-request-invalid' },
    { error: GrpcUrlError, code: 'grpc-request-invalid' },
    { error: GrpcDefinitionMissingError, code: 'grpc-definition-missing' },
];

/** A certificate or a key nothing can be dialled with reads as it does on an HTTP send. */
const CODE_OF_CERTIFICATE: Record<ClientCertificateError['reason'], ErrorCode> = {
    'client-certificate': 'network-tls-client-cert',
    'tls-passphrase': 'network-tls-passphrase',
};

/**
 * The refusal an error of a run becomes, wherever the run was asked from: a window, a terminal or
 * an agent. The code is what the caller decides on; the message is for the log alone.
 */
export function failureOfRun(error: unknown): Err {
    const coded = CODE_OF_CLASS.find((entry) => error instanceof entry.error);

    // The token did not come: refused by the server, an endpoint not to be trusted, or stopped.
    if (error instanceof AuthTokenError) {
        return failure(error.code, error.message);
    }

    // A gRPC call already says which of its refusals it is.
    if (error instanceof GrpcSendError) {
        return failure(error.code, error.message);
    }

    if (error instanceof ClientCertificateError) {
        return failure(CODE_OF_CERTIFICATE[error.reason], error.message);
    }

    if (coded !== undefined && error instanceof Error) {
        return failure(coded.code, error.message);
    }

    return failure('unknown', String(error));
}
