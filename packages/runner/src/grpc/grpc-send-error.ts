import type { ErrorCode } from '@mandor/ipc';

import type { CutAnswer } from './cut-answer.js';

/** A gRPC call that ends in a refusal: which one, and what of the answer had arrived. */
export class GrpcSendError extends Error {
    readonly code: ErrorCode;
    readonly cut: CutAnswer | undefined;

    constructor(code: ErrorCode, message: string, cut?: CutAnswer) {
        super(message);
        this.name = 'GrpcSendError';
        this.code = code;
        this.cut = cut;
    }
}
