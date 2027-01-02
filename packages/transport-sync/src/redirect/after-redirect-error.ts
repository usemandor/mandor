/**
 * A hop that failed with no answer after the server had redirected. It crosses the loops as it is,
 * and `sendFailure` reads from it that the request did reach a server: the first one.
 */
export class AfterRedirectError extends Error {
    constructor(readonly why: unknown) {
        super('the send failed after a redirect', { cause: why });
        this.name = 'AfterRedirectError';
    }
}
