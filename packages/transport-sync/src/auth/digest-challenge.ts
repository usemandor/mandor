type Header = readonly [string, string];

/** The parameters of a Digest challenge, by lower-case name: `realm`, `nonce`, `qop`… */
export type DigestChallenge = Record<string, string>;

/** Where a Digest challenge starts: the start of the header, or after a comma of another one. */
const DIGEST_START = /(?:^|,)\s*digest\s+/gi;

/**
 * One `name=value` of the challenge, quoted or bare, after an optional comma. Sticky: it stops
 * at the name of the next scheme, which no `=` follows.
 */
const PARAMETER = /\s*(?:,\s*)?([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s,"]*))/y;

/** The parameters written from `from` on, and where they end. */
function parametersFrom(text: string, from: number): { challenge: DigestChallenge; end: number } {
    const challenge: DigestChallenge = {};
    let end = from;

    PARAMETER.lastIndex = from;

    for (let match = PARAMETER.exec(text); match !== null; match = PARAMETER.exec(text)) {
        const [, name, quoted, bare] = match;

        end = PARAMETER.lastIndex;
        challenge[String(name).toLowerCase()] =
            quoted === undefined ? String(bare) : quoted.replace(/\\(.)/g, '$1');
    }

    return { challenge, end };
}

/** The Digest challenges of one header line, looking for each past the end of the one before. */
function challengesIn(value: string): DigestChallenge[] {
    const challenges: DigestChallenge[] = [];

    DIGEST_START.lastIndex = 0;

    while (DIGEST_START.exec(value) !== null) {
        const { challenge, end } = parametersFrom(value, DIGEST_START.lastIndex);

        challenges.push(challenge);
        DIGEST_START.lastIndex = end;
    }

    return challenges;
}

/**
 * Every Digest challenge a 401 carries in its `WWW-Authenticate`, wherever each sits among the
 * challenges of other schemes, in the order the server offers them: its order of preference.
 */
export function digestChallengesOf(headers: readonly Header[]): DigestChallenge[] {
    return headers
        .filter(([name]) => name.toLowerCase() === 'www-authenticate')
        .flatMap(([, value]) => challengesIn(value));
}
