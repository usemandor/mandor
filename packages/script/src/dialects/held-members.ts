import type { AnyNode, MemberExpression } from 'acorn';

import { callOf, wordOf, wordsPast } from './chain-words.js';
import { isKnownChain, type Held, type ScriptEdit } from './dialect.js';
import { RESPONSE_WORDS } from './postman-dialect.js';
import { builtInNames } from './replaced-names.js';

/** A member read of a held value, and what holds it: `ancestors` end with the member itself. */
export type MemberRead = {
    member: MemberExpression;
    ancestors: readonly AnyNode[];
    source: string;
};

/** The edits that write a read as `mandor` has it, or nothing when it has no match. */
type MemberRule = (read: MemberRead) => readonly ScriptEdit[] | undefined;

function same(): readonly ScriptEdit[] {
    return [];
}

function named(word: string): MemberRule {
    return ({ member: { property } }) => [{ from: property.start, text: word, to: property.end }];
}

const HEADER_READS: ReadonlySet<string> = new Set(['get', 'has']);

function headerRead({ ancestors, member }: MemberRead): readonly ScriptEdit[] | undefined {
    const [word = ''] = wordsPast(ancestors, ancestors.length - 1, member);

    return HEADER_READS.has(word) ? [] : undefined;
}

function assertion({ ancestors, member }: MemberRead): readonly ScriptEdit[] | undefined {
    const rest = wordsPast(ancestors, ancestors.length - 1, member);

    return isKnownChain(rest, RESPONSE_WORDS) ? [] : undefined;
}

function replaced({ ancestors, member, source }: MemberRead): readonly ScriptEdit[] | undefined {
    const call = callOf(member, ancestors.at(-2));

    return call === undefined ? undefined : builtInNames(source, call);
}

const MEMBERS: Record<Held, ReadonlyMap<string, MemberRule>> = {
    response: new Map([
        ['code', named('status')],
        ['responseTime', named('time')],
        ['json', same],
        ['text', same],
        ['headers', headerRead],
        ['to', assertion],
    ]),
    variables: new Map([
        ['get', same],
        ['set', same],
        ['has', same],
        ['replaceIn', replaced],
    ]),
};

/** How a read of a member of a held value is written. A computed one only a run would tell. */
export function readOfHeld(held: Held, read: MemberRead): readonly ScriptEdit[] | undefined {
    const rule = read.member.computed ? undefined : MEMBERS[held].get(wordOf(read.member));

    return rule?.(read);
}
