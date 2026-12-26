import type { ErrorCode } from '@mandor/ipc';

/**
 * A token that did not come: the server refused, the endpoint is not one to trust, the person
 * stopped the flow, or no person is there to sign in. The code is what the interface decides on;
 * the message, what the server said when it refused, is shown under it.
 */
export class AuthTokenError extends Error {
    /** The refusals a token flow can end in: each one a code the interface has a text for. */
    readonly code: Extract<ErrorCode, 'auth-token-failed' | 'auth-cancelled' | 'auth-interactive'>;

    /** The status of the answer that refused, when a server did. */
    readonly status: number | undefined;

    constructor(code: AuthTokenError['code'], detail: string, status?: number) {
        super(detail);
        this.name = 'AuthTokenError';
        this.code = code;
        this.status = status;
    }
}
