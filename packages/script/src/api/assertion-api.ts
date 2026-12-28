import type { ApiParameter } from './api-entry.js';

/**
 * A word of what an assertion gives back (`mandor.expect(value)` or `mandor.response.to`): a word
 * of the chain, a modifier, a flag, a verb or a measure.
 */
export type AssertionWord = {
    name: string;
    /**
     * A chain word, a modifier and a flag are read as a property; a verb is called. A measure is
     * both: read, the assertion goes on from it (`include.members`, `length.above`); called, it
     * asserts.
     */
    kind: 'chain' | 'modifier' | 'flag' | 'verb' | 'measure';
    /** For a verb, its call signature; for a measure, its type; for the rest, nothing. */
    signature?: string;
    docKey: string;
    parameters: readonly ApiParameter[];
};

/** Where the texts of a list of words live: `script.<space>.*` and `script.<space>Param.*`. */
type Space = 'assertion' | 'responseAssertion';

/** The chain words: they read well and assert nothing. One text explains them all. */
const CHAIN = [
    'to',
    'be',
    'been',
    'is',
    'that',
    'and',
    'have',
    'has',
    'with',
    'of',
    'which',
    'at',
    'same',
    'but',
    'does',
    'still',
    'also',
];

/** The words that change what the words after them assert. */
const MODIFIERS = ['deep', 'nested', 'own', 'ordered', 'any', 'all', 'itself'];

function word(
    space: Space,
    kind: AssertionWord['kind'],
    name: string,
    docKey = name,
): AssertionWord {
    return { name, kind, docKey: `script.${space}.${docKey}`, parameters: [] };
}

/** A verb of `space`: its signature and its parameters, each with the key of its text. */
export function assertionVerb(
    space: Space,
    name: string,
    signature: string,
    parameters: readonly string[],
): AssertionWord {
    return {
        ...word(space, 'verb', name),
        signature,
        parameters: parameters.map((parameter) => ({
            name: parameter,
            docKey: `script.${space}Param.${name}.${parameter}`,
        })),
    };
}

/** A flag of `space`: read as a property, it asserts. */
export function assertionFlag(space: Space, name: string, docKey = name): AssertionWord {
    return word(space, 'flag', name, docKey);
}

/** `not` and the chain words, explained by the texts of `expect`: they mean the same anywhere. */
export const CHAIN_WORDS: readonly AssertionWord[] = [
    word('assertion', 'modifier', 'not'),
    ...CHAIN.map((name) => word('assertion', 'chain', name, 'chain')),
];

/** A verb and its synonyms, which take the texts of the first name. */
function verbs(
    names: readonly [string, ...string[]],
    signature: string,
    parameters: readonly string[],
): AssertionWord[] {
    const first = assertionVerb('assertion', names[0], signature, parameters);

    return names.map((name) => ({ ...first, name }));
}

/** Words read or called, as `include` in `include.members` and in `include(2)`. */
function measures(
    names: readonly [string, ...string[]],
    call: string,
    parameters: readonly string[],
): AssertionWord[] {
    return verbs(names, `(${call}) & Assertion`, parameters).map((verb) => {
        return { ...verb, kind: 'measure' };
    });
}

/** A bound of a number or a date, and its synonyms. */
function bound(names: readonly [string, ...string[]]): AssertionWord[] {
    return verbs(names, '(limit: number | Date, message?: string): Assertion', [
        'limit',
        'message',
    ]);
}

/** The words of the chai of Postman that the guest of `expect` gives: the types and docs read it. */
export const ASSERTION_API: readonly AssertionWord[] = [
    ...CHAIN_WORDS,
    ...MODIFIERS.map((name) => word('assertion', 'modifier', name)),
    ...verbs(['equal', 'equals', 'eq'], '(expected: unknown, message?: string): Assertion', [
        'expected',
        'message',
    ]),
    ...verbs(['eql', 'eqls'], '(expected: unknown, message?: string): Assertion', [
        'expected',
        'message',
    ]),
    ...measures(
        ['include', 'includes', 'contain', 'contains'],
        '(item: unknown, message?: string) => Assertion',
        ['item', 'message'],
    ),
    ...measures(['a', 'an'], '(type: string, message?: string) => Assertion', ['type', 'message']),
    ...measures(['lengthOf', 'length'], '(length: number, message?: string) => Assertion', [
        'length',
        'message',
    ]),
    ...verbs(['match', 'matches'], '(pattern: RegExp, message?: string): Assertion', [
        'pattern',
        'message',
    ]),
    ...verbs(['string'], '(text: string, message?: string): Assertion', ['text', 'message']),
    ...verbs(['property'], '(name: PropertyKey, value?: unknown, message?: string): Assertion', [
        'name',
        'value',
        'message',
    ]),
    ...verbs(
        ['ownProperty', 'haveOwnProperty'],
        '(name: PropertyKey, value?: unknown, message?: string): Assertion',
        ['name', 'value', 'message'],
    ),
    ...verbs(['keys', 'key'], '(...keys: unknown[]): Assertion', ['keys']),
    ...verbs(['members'], '(members: unknown[], message?: string): Assertion', [
        'members',
        'message',
    ]),
    ...verbs(['oneOf'], '(values: unknown[], message?: string): Assertion', ['values', 'message']),
    ...verbs(['instanceof', 'instanceOf'], '(type: Function, message?: string): Assertion', [
        'type',
        'message',
    ]),
    ...verbs(
        ['throw', 'throws', 'Throw'],
        '(error?: unknown, matcher?: string | RegExp, message?: string): Assertion',
        ['error', 'matcher', 'message'],
    ),
    ...verbs(['respondTo', 'respondsTo'], '(method: string, message?: string): Assertion', [
        'method',
        'message',
    ]),
    ...verbs(
        ['satisfy', 'satisfies'],
        '(matcher: (value: any) => unknown, message?: string): Assertion',
        ['matcher', 'message'],
    ),
    ...bound(['above', 'gt', 'greaterThan']),
    ...bound(['least', 'gte', 'greaterThanOrEqual']),
    ...bound(['below', 'lt', 'lessThan']),
    ...bound(['most', 'lte', 'lessThanOrEqual']),
    ...verbs(
        ['within'],
        '(start: number | Date, finish: number | Date, message?: string): Assertion',
        ['start', 'finish', 'message'],
    ),
    ...verbs(
        ['closeTo', 'approximately'],
        '(expected: number, delta: number, message?: string): Assertion',
        ['expected', 'delta', 'message'],
    ),
    ...['ok', 'true', 'false', 'null', 'undefined', 'NaN', 'empty', 'finite'].map((name) => {
        return assertionFlag('assertion', name);
    }),
    ...['exist', 'exists'].map((name) => assertionFlag('assertion', name, 'exist')),
];
