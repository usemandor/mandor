import { DYNAMIC_NAMES, POSTMAN_DYNAMIC_NAMES } from '@mandor/vars';
import type { CallExpression } from 'acorn';

import { renamed, type DialectRule, type ScriptEdit } from './dialect.js';

const BUILT_IN = /(?<=\{\{)\$[A-Za-z]\w*(?=\}\})/gu;

// A name of `mandor` stands as it is: `$uuid` is no name of Postman, and it resolves all the same.
const OWN: ReadonlySet<string> = new Set(DYNAMIC_NAMES);

function writtenAs(name: string): string | undefined {
    return OWN.has(name) ? name : POSTMAN_DYNAMIC_NAMES.get(name);
}

/** The edits that write each built-in name of a stretch as `mandor` has it, or none for one it has not. */
function namesIn(source: string, from: number, to: number): ScriptEdit[] | undefined {
    const found = [...source.slice(from, to).matchAll(BUILT_IN)].map((match) => ({
        name: match[0],
        at: from + match.index,
        written: writtenAs(match[0]),
    }));

    if (found.some(({ written }) => written === undefined)) {
        return undefined;
    }

    return found
        .filter(({ name, written }) => name !== written)
        .map(({ at, name, written = name }) => ({ from: at, text: written, to: at + name.length }));
}

/**
 * The edits of the built-in names the argument of a call writes, which are those of the other app:
 * left as they were, they would stay in the text without a word. None for a name `mandor` has not.
 */
export function builtInNames(source: string, call: CallExpression): ScriptEdit[] | undefined {
    const [argument] = call.arguments;

    return argument === undefined ? [] : namesIn(source, argument.start, argument.end);
}

/**
 * The function that resolves the placeholders of a text, which `mandor` names `text`. A built-in
 * name it has not keeps the call marked.
 */
export function replacedNames(text: string): DialectRule {
    const rename = renamed(text);

    return (match) => {
        const names = match.call === undefined ? [] : builtInNames(match.source, match.call);
        const edits = rename(match);

        return names === undefined || edits === undefined ? undefined : [...edits, ...names];
    };
}
