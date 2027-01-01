/**
 * An error as OpenSSL writes it: thread, `error`, code, library, function and reason, then the
 * source file and line, and the TLS alert when it is one. Electron carries BoringSSL, which writes
 * it the same way with its number in small letters and a constant for its reason.
 */
const OPENSSL =
    /(?:[0-9A-Fa-f]+:)?error:[0-9A-Fa-f]+:[^:\n]*:[^:\n]*:([^:\n]+)(?::[^\n]*:\d+:(?:SSL alert number \d+)?)?\n?/g;

/** A reason of BoringSSL: `WRONG_VERSION_NUMBER`, for the "wrong version number" of OpenSSL. */
const CONSTANT = /^[A-Z][A-Z\d]*(?:_[A-Z\d]+)+$/;

function spelled(reason: string): string {
    return CONSTANT.test(reason) ? reason.toLowerCase().replaceAll('_', ' ') : reason;
}

/** The same text with each OpenSSL error told by its reason alone, in the words of OpenSSL. */
export function opensslWords(text: string): string {
    return spelled(text.replace(OPENSSL, (_, reason: string) => spelled(reason)));
}
