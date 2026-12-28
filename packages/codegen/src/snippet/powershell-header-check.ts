/**
 * The headers .NET reads before it sends them: PowerShell throws on a value it cannot parse,
 * unless the check is skipped, a flag Windows PowerShell 5.1 does not have.
 */
const CHECKED = /* @__PURE__ */ new Set([
    'accept',
    'accept-charset',
    'accept-encoding',
    'accept-language',
    'allow',
    'authorization',
    'cache-control',
    'connection',
    'content-disposition',
    'content-encoding',
    'content-language',
    'content-length',
    'content-location',
    'content-md5',
    'content-range',
    'content-type',
    'cookie',
    'date',
    'expect',
    'expires',
    'from',
    'host',
    'if-match',
    'if-modified-since',
    'if-none-match',
    'if-range',
    'if-unmodified-since',
    'last-modified',
    'max-forwards',
    'pragma',
    'proxy-authorization',
    'range',
    'referer',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'user-agent',
    'via',
    'warning',
]);

const NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const WORD = String.raw`[\w.+*-]+`;
const WEIGHT = String.raw`(?:; ?q=(?:0\.\d|1))?`;
const CREDENTIAL = /^[A-Za-z][\w-]* [\w.~+/-]+=*$/;

function listOf(item: string): RegExp {
    return new RegExp(`^${item}${WEIGHT}(?:, ?${item}${WEIGHT})*$`);
}

/** The plain shape of the headers people write: what matches is sent with the check on. */
const PLAIN = /* @__PURE__ */ new Map<string, RegExp>([
    ['accept', listOf(`${WORD}/${WORD}`)],
    ['accept-encoding', listOf(WORD)],
    ['accept-language', listOf(WORD)],
    ['authorization', CREDENTIAL],
    ['proxy-authorization', CREDENTIAL],
    ['cache-control', /^(?:no-cache|no-store|max-age=\d{1,9})$/],
    ['cookie', /./],
    ['content-type', /^[\w.+-]+\/[\w.+-]+(?:; ?charset=[\w-]+)?$/],
    ['user-agent', /^[\w.-]+(?:\/[\w.-]+)?$/],
]);

/** Whether the header is sure to go with the check on. In doubt, it is not. */
export function passesPowershellCheck([name, value]: [string, string]): boolean {
    const key = name.toLowerCase();

    if (!NAME.test(name) || /[\r\n\0]/.test(value)) {
        return false;
    }

    return !CHECKED.has(key) || (PLAIN.get(key)?.test(value) ?? false);
}
