import { StompProtocolError } from './stomp-protocol-error.js';
import type { StompVersion } from './stomp-version.js';

/** The characters a header escapes, each with the letter that stands for it. */
export type Escapes = ReadonlyMap<string, string>;

const NONE: Escapes = new Map();

const OF_1_1: readonly (readonly [string, string])[] = [
    ['\\', '\\'],
    ['\n', 'n'],
    [':', 'c'],
];

const ESCAPES: Record<StompVersion, Escapes> = {
    '1.0': NONE,
    '1.1': new Map(OF_1_1),
    '1.2': new Map([...OF_1_1, ['\r', 'r']]),
};

/** The greetings travel as written in every version: they are read before one is agreed. */
const AS_WRITTEN: ReadonlySet<string> = new Set(['CONNECT', 'STOMP', 'CONNECTED']);

export function isAsWritten(command: string): boolean {
    return AS_WRITTEN.has(command);
}

/** What the headers of a frame escape; with no version agreed yet, nothing. */
export function escapesOf(command: string, version: StompVersion | undefined): Escapes {
    return version === undefined || isAsWritten(command) ? NONE : ESCAPES[version];
}

export function escapeHeader(text: string, escapes: Escapes): string {
    return text.replace(/[\\\n\r:]/gu, (found) => {
        const letter = escapes.get(found);

        return letter === undefined ? found : `\\${letter}`;
    });
}

/**
 * How the headers of a frame are read. An ERROR that comes before a version is agreed is from a
 * server that may escape as 1.2 does: what 1.2 knows is read, and the rest stays as written.
 */
export function headerReader(
    command: string,
    version: StompVersion | undefined,
): (text: string) => string {
    if (version === undefined && command === 'ERROR') {
        return unescapeKnown;
    }

    const escapes = escapesOf(command, version);

    return (text) => unescapeHeader(text, escapes);
}

function unescapeKnown(text: string): string {
    const plain = new Map([...ESCAPES['1.2']].map(([character, letter]) => [letter, character]));

    return text.replace(/\\(.?)/gsu, (found, letter: string) => plain.get(letter) ?? found);
}

/** Reads the escapes in one pass, so an escaped backslash never starts another one. */
export function unescapeHeader(text: string, escapes: Escapes): string {
    const plain = new Map([...escapes].map(([character, letter]) => [letter, character]));

    if (plain.size === 0) {
        return text;
    }

    return text.replace(/\\(.?)/gsu, (found, letter: string) => {
        const character = plain.get(letter);

        if (character === undefined) {
            throw new StompProtocolError('protocol', `unknown header escape ${found}`);
        }

        return character;
    });
}
