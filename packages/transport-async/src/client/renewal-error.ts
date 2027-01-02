/**
 * Why the request of a new attempt could not be made again, told by whoever renews it: the reason
 * the attempt failed for, and the words of whoever refused, when there are words to show.
 */
export class RenewalError extends Error {
    constructor(
        readonly reason:
            'auth' | 'sign-in' | 'script' | 'timeout' | 'tls' | 'refused' | 'proxy-url' | 'unknown',
        readonly answer?: string | undefined,
    ) {
        super(answer ?? reason);
        this.name = 'RenewalError';
    }
}
