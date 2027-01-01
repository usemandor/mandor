/**
 * An error as OpenSSL writes it: thread, `error`, code, library, function and reason, then the
 * source file and line, and the TLS alert when it is one.
 */
const OPENSSL =
    /(?:[0-9A-F]+:)?error:[0-9A-F]+:[^:\n]*:[^:\n]*:([^:\n]+)(?::[^\n]*:\d+:(?:SSL alert number \d+)?)?\n?/g;

/** The same text with each OpenSSL error told by its reason alone. */
export function opensslWords(text: string): string {
    return text.replace(OPENSSL, '$1');
}
