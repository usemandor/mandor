/** A client certificate node cannot read, refused before anything is dialed. */
export class ClientCertError extends Error {
    constructor(
        readonly reason: 'tls-client-cert' | 'tls-passphrase',
        detail: string,
    ) {
        super(`the client certificate cannot be used: ${detail}`);
        this.name = 'ClientCertError';
    }
}
