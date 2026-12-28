/**
 * `read` is part of the request and `unsupported` is named to whoever reads the command. A saved
 * request has no use for the other two: an `unheeded` one changes what a send does or what comes
 * back of it, and an `inert` one changes nothing here, being curl's own chatter or what Mandor
 * does anyway.
 */
type CurlOptionKind = 'read' | 'inert' | 'unheeded' | 'unsupported';
export type CurlOption = { name: string; takesValue: boolean; kind: CurlOptionKind };

/** A long list that is only read: one text, split at its spaces. */
function wordsOf(text: string): string[] {
    return text.trim().split(/\s+/);
}

// One group per kind and arity. `name:letter` is the long name and its short letter.
const GROUPS: readonly { kind: CurlOptionKind; takesValue: boolean; specs: readonly string[] }[] = [
    {
        kind: 'read',
        takesValue: true,
        specs: [
            'request:X',
            'header:H',
            'data:d',
            'data-ascii',
            'data-raw',
            'data-binary',
            'data-urlencode',
            'json',
            'form:F',
            'form-string',
            'user:u',
            'cookie:b',
            'user-agent:A',
            'referer:e',
            'max-redirs',
            'max-time:m',
            'url',
            'oauth2-bearer',
            'url-query',
            'range:r',
        ],
    },
    {
        kind: 'read',
        takesValue: false,
        specs: [
            'get:G',
            'head:I',
            'location:L',
            'location-trusted',
            'insecure:k',
            'post301',
            'post302',
        ],
    },
    {
        kind: 'inert',
        takesValue: false,
        specs: wordsOf(`
        silent:s show-error:S verbose:v no-buffer:N no-progress-meter progress-bar:#
        styled-output no-styled-output trace-time globoff:g compressed disable:q http2 basic
        tcp-nodelay tcp-fastopen no-keepalive
        `),
    },
    {
        kind: 'inert',
        takesValue: true,
        specs: ['keepalive-time', 'keepalive-cnt'],
    },
    {
        kind: 'unheeded',
        takesValue: false,
        specs: wordsOf(`
        include:i fail:f fail-with-body remote-name:O remote-header-name:J path-as-is
        http1.0:0 http1.1 http2-prior-knowledge http3 ipv4:4 ipv6:6 ssl-no-revoke digest ntlm
        negotiate anyauth tlsv1 tlsv1.0 tlsv1.1 tlsv1.2 tlsv1.3 sslv2 sslv3 ssl ssl-reqd
        false-start http0.9 raw tr-encoding no-sessionid no-alpn no-npn no-clobber create-dirs
        junk-session-cookies:j ignore-content-length remote-time:R remote-name-all parallel:Z
        parallel-immediate disallow-username-in-url proxy-insecure netrc:n netrc-optional
        doh-insecure cert-status suppress-connect-headers xattr append:a crlf use-ascii:B
        list-only:l show-headers ca-native http3-only retry-all-errors retry-connrefused
        `),
    },
    {
        kind: 'unheeded',
        takesValue: true,
        specs: wordsOf(`
        output:o write-out:w retry retry-delay retry-max-time connect-timeout cookie-jar:c
        dump-header:D stderr trace trace-ascii limit-rate speed-time:y speed-limit:Y proto
        proto-default proto-redir noproxy tls-max ciphers tls13-ciphers curves dns-servers
        dns-interface dns-ipv4-addr dns-ipv6-addr doh-url etag-save etag-compare
        expect100-timeout happy-eyeballs-timeout-ms local-port max-filesize output-dir
        parallel-max rate time-cond:z create-file-mode libcurl krb login-options netrc-file
        pinnedpubkey crlfile tlsuser tlspassword tlsauthtype service-name alt-svc hsts
        `),
    },
    {
        kind: 'unsupported',
        takesValue: true,
        specs: [
            'proxy:x',
            'proxy-user:U',
            'cert:E',
            'key',
            'cacert',
            'capath',
            'cert-type',
            'key-type',
            'pass',
            'upload-file:T',
            'resolve',
            'connect-to',
            'unix-socket',
            'abstract-unix-socket',
            'interface',
            'config:K',
            'preproxy',
            'socks4',
            'socks4a',
            'socks5',
            'socks5-hostname',
            'aws-sigv4',
        ],
    },
];

const OPTIONS = new Map<string, CurlOption>();
const SHORT = new Map<string, string>();

function register(spec: string, { kind, takesValue }: Omit<CurlOption, 'name'>): void {
    const [name = '', letter] = spec.split(':');

    OPTIONS.set(name, { name, takesValue, kind });

    if (letter !== undefined) {
        SHORT.set(letter, name);
    }
}

for (const { specs, ...traits } of GROUPS) {
    for (const spec of specs) {
        register(spec, traits);
    }
}

/** Every option the reader knows, by its long name without dashes. */
export const CURL_OPTIONS: ReadonlyMap<string, CurlOption> = OPTIONS;

/** Short letters to long names. */
export const CURL_SHORT_OPTIONS: ReadonlyMap<string, string> = SHORT;
