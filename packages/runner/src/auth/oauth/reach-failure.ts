import { AuthTokenError } from '../auth-token-error.js';
import { refusalText } from './refusal-text.js';

/** The codes a send gives a server it could not talk to: a token endpoint is told the same way. */
type ReachCode = Extract<
    AuthTokenError['code'],
    'request-unreachable' | 'request-tls' | 'request-timeout' | 'request-closed'
>;

/** The system and undici codes that are not a server out of reach, nor a certificate. */
const CODE_OF_SYSTEM: ReadonlyMap<string, ReachCode> = new Map<string, ReachCode>([
    ['UND_ERR_CONNECT_TIMEOUT', 'request-timeout'],
    ['UND_ERR_HEADERS_TIMEOUT', 'request-timeout'],
    ['UND_ERR_BODY_TIMEOUT', 'request-timeout'],
    ['ECONNRESET', 'request-closed'],
    ['EPIPE', 'request-closed'],
    ['UND_ERR_SOCKET', 'request-closed'],
]);

/**
 * What kept a request from its answer: the deadline that ran out, or what `fetch` wraps in its
 * `fetch failed`. Anything else is not the network's and keeps its class.
 */
function causeOf(error: unknown): Error | undefined {
    if (!(error instanceof Error)) {
        return undefined;
    }

    if (error.name === 'TimeoutError') {
        return error;
    }

    return error instanceof TypeError && error.cause instanceof Error ? error.cause : undefined;
}

/** Node gives a connection to several addresses the error of each attempt, always an `Error`. */
type FailedAttempts = AggregateError & { errors: readonly Error[] };

function isFailedAttempts(cause: Error): cause is FailedAttempts {
    return cause instanceof AggregateError;
}

/** A name with several addresses fails with every attempt at once, and no words of its own. */
function attemptsOf(cause: Error): readonly Error[] {
    return isFailedAttempts(cause) ? cause.errors : [cause];
}

function systemCodeOf(cause: Error): string {
    const [first] = attemptsOf(cause);
    const code: unknown = first !== undefined && 'code' in first ? first.code : undefined;

    return typeof code === 'string' ? code : '';
}

function codeOf(cause: Error): ReachCode {
    const code = systemCodeOf(cause);

    if (cause.name === 'TimeoutError') {
        return 'request-timeout';
    }

    if (/CERT|TLS|SSL|VERIFY/u.test(code) || /certificate|tls\/ssl/iu.test(cause.message)) {
        return 'request-tls';
    }

    return CODE_OF_SYSTEM.get(code) ?? 'request-unreachable';
}

/** The system's own words, as a send shows them under its reason. */
function wordsOf(cause: Error): string {
    const words = attemptsOf(cause).map((each) => each.message);
    const said = [...new Set(words.filter((line) => line !== ''))].join(', ');

    return said === '' ? systemCodeOf(cause) : said;
}

/** The refusal of a token endpoint that gave no answer, naming its host and why. */
export function reachFailure(url: string, error: unknown): AuthTokenError | undefined {
    const cause = causeOf(error);

    if (cause === undefined) {
        return undefined;
    }

    const detail = `${new URL(url).host}: ${wordsOf(cause)}`;

    return new AuthTokenError(codeOf(cause), refusalText(detail));
}
