/**
 * Why a request ended without a response. The list is closed: every reason a request can die
 * has a name here, and a consumer can switch over it without a default branch for the unknown.
 * New transport behaviour extends this list; it never comes with a bare `Error`.
 */
export type SyncSendReason =
    | 'scheme'
    | 'dns'
    | 'refused'
    | 'timeout-connect'
    | 'timeout-total'
    | 'aborted'
    | 'tls'
    /** The port answers in plain text: it speaks no TLS. */
    | 'tls-plain'
    /** The line was cut while TLS was still greeting: the port may speak none. */
    | 'tls-cut'
    /** The server asks for a client certificate and got none. */
    | 'tls-client-required'
    /** The lowest version the request allows is above the highest. */
    | 'tls-versions'
    /** Client and server share no version or no cipher suite. */
    | 'tls-mismatch'
    /** No trusted authority signed the certificate of the server. */
    | 'tls-authority'
    /** The client certificate and its key cannot be read, or do not belong together. */
    | 'tls-client-cert'
    /** The passphrase of the client key or bundle is missing or wrong. */
    | 'tls-passphrase'
    /** The list of cipher suites names none OpenSSL knows. */
    | 'tls-ciphers'
    | 'http-version'
    | 'redirect-scheme'
    | 'redirect-limit'
    /** The server took the request and redirected to an address nobody answers at. */
    | 'redirect-unreached'
    /** The proxy speaks a protocol no agent of the transport dials. */
    | 'proxy-scheme'
    /** The address of the proxy is no URL. */
    | 'proxy-url'
    /** The proxy asks for a user and a password, and none were written. */
    | 'proxy-auth'
    /** The proxy did not take the user and password written. */
    | 'proxy-refused'
    /** The proxy is off, its name does not resolve, or it would not carry the request. */
    | 'proxy-failed'
    /** The proxy cut a request it had already taken. */
    | 'proxy-cut'
    /** The body grew past the largest the request allows. */
    | 'too-large'
    /** No route reaches the address, or the system gave up on the connection. */
    | 'unreachable'
    /** The other side ended the connection before the answer came whole. */
    | 'closed'
    /** The server answered with something that is no HTTP, or a body its encoding cannot undo. */
    | 'unreadable'
    /** The request carries something HTTP does not let through, a header or a method. */
    | 'invalid'
    | 'unknown';
