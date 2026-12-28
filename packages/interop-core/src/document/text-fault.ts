import { printParseErrorCode, visit } from 'jsonc-parser';
import { parseDocument } from 'yaml';

import type { InteropFile } from '../format/interop-format.js';

/** Where a text stops being readable: in which syntax, whether it merely ends too soon, and where. */
export type TextFault = { syntax: 'json' | 'yaml'; cut: boolean; line: number };

/** The first thing wrong with a text: where it is, and whether the text ran out there. */
type Stop = { offset: number; cut: boolean };

const BYTE_ORDER_MARK = '\uFEFF';

/** What jsonc calls a token the text may have run out in the middle of. */
const UNFINISHED: ReadonlySet<string> = new Set([
    'InvalidSymbol',
    'UnexpectedEndOfNumber',
    'UnexpectedEndOfString',
]);

function readsAsJson(text: string): boolean {
    try {
        JSON.parse(text);

        return true;
    } catch {
        return false;
    }
}

/** A JSON error sits at the end of the text, or in a token that runs into it. */
function jsonStop(text: string, end: number): Stop {
    let first: Stop | undefined;

    visit(
        text,
        {
            onError: (error, offset, length) => {
                const ran = UNFINISHED.has(printParseErrorCode(error)) && offset + length >= end;

                first ??= { offset, cut: offset >= end || ran };
            },
        },
        { disallowComments: true },
    );

    return first ?? { offset: end, cut: false };
}

/** How each syntax says where it stops, given where the YAML reader met its first error. */
const STOPS: Record<TextFault['syntax'], (text: string, end: number, met: number) => Stop> = {
    json: jsonStop,
    yaml: (_, end, met) => ({ offset: met, cut: met >= end }),
};

function syntaxOf(text: string): TextFault['syntax'] {
    const first = text.trimStart().charAt(0);

    return first === '{' || first === '[' ? 'json' : 'yaml';
}

function lineOf(text: string, offset: number): number {
    return text.slice(0, offset).split('\n').length;
}

/**
 * Where a text stops being read, or nothing for one that reads by either of the two ways the app
 * reads a document: as JSON, or as YAML. A text that opens with a brace or a bracket is told of as
 * JSON, any other as YAML. The line counts from 1, and a cut one is the last that says anything.
 */
export function textFault(text: string): TextFault | undefined {
    const body = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
    const [error] = readsAsJson(body) ? [] : parseDocument(body).errors;

    if (error === undefined) {
        return undefined;
    }

    const end = body.trimEnd().length;
    const syntax = syntaxOf(body);
    const { offset, cut } = STOPS[syntax](body, end, error.pos[0]);

    return { syntax, cut, line: lineOf(body, Math.min(offset, end)) };
}

/**
 * Where the one text of a document stops being readable. Several files are a folder, where which of
 * them the person meant is not known: nothing is said of them.
 */
export function soleTextFault(files: readonly InteropFile[]): TextFault | undefined {
    const [only, ...more] = files;

    return only === undefined || more.length > 0 ? undefined : textFault(only.text);
}
