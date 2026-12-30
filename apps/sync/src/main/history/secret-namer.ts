import type { NamedSecret } from '@mandor/runner';
import { spellingsOf } from '@mandor/vars';

/** How a Basic header carries its pair, and how one already read back says it. */
const BASIC = /^Basic ([A-Za-z0-9+/]+={0,2})$/iu;

export type Namer = (text: string) => string;

/** Every text a value may appear as, with the variable it came from. */
function spelledSecrets(secrets: readonly NamedSecret[]): Map<string, string> {
    const spelled = new Map<string, string>();

    for (const [name, value] of secrets.filter(([, value]) => value !== '')) {
        const inJson = JSON.stringify(value).slice(1, -1);

        [...spellingsOf(value), inJson].forEach((spelling) => spelled.set(spelling, name));
    }

    return spelled;
}

/**
 * Cuts the text at each spelling and joins the pieces with the placeholder, the longest first: the
 * pieces are what is left to search, so no shorter value is found inside a placeholder.
 */
function namedFrom(text: string, spellings: readonly [string, string][], at: number): string {
    const found = spellings[at];

    if (found === undefined) {
        return text;
    }

    const [spelling, name] = found;

    return text
        .split(spelling)
        .map((piece) => namedFrom(piece, spellings, at + 1))
        .join(`{{${name}}}`);
}

/**
 * Writes the name of its variable where a text carries a secret, as it is or as a URL or a JSON
 * writes it. No value is too short: what is written resolves back to the same request.
 */
export function secretNamer(secrets: readonly NamedSecret[]): Namer {
    const spellings = [...spelledSecrets(secrets)].sort(
        ([first], [second]) => second.length - first.length,
    );

    return (text) => namedFrom(text, spellings, 0);
}

/** The pair a Basic header says, when its bytes read as text. */
function basicPairOf(value: string): string | undefined {
    const encoded = BASIC.exec(value)?.[1];

    if (encoded === undefined) {
        return undefined;
    }

    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(encoded, 'base64'));
    } catch {
        return undefined;
    }
}

/** A header with its secrets named; inside a Basic pair too, which is then left readable. */
export function namedHeader(
    [name, value]: readonly [string, string],
    named: Namer,
): [string, string] {
    const pair = basicPairOf(value);

    if (pair !== undefined && named(pair) !== pair) {
        return [name, `Basic ${named(pair)}`];
    }

    return [name, named(value)];
}
