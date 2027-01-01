/** What each reason says before the words of OpenSSL. */
const WORDS = {
    'client-certificate': 'the client certificate cannot be used',
    'tls-passphrase': 'the passphrase does not open the client key',
} as const;

/**
 * A client certificate or key nothing can be dialled with, refused before anything is. The
 * passphrase is not repeated.
 */
export class ClientCertificateError extends Error {
    constructor(
        readonly reason: keyof typeof WORDS,
        detail: string,
    ) {
        super(`${WORDS[reason]}: ${detail}`);
        this.name = 'ClientCertificateError';
    }
}
