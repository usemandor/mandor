import { visit as visitJson } from 'jsonc-parser';
import { isScalar, parseDocument, visit as visitYaml } from 'yaml';

import { isExactNumber } from './exact-number.js';

/** A number as a text writes it: where it starts and what it says. */
type Written = { at: number; literal: string };

/** What a text says: its numbers, and every value and key as a reader would write it again. */
export type Scalars = { numbers: Written[]; said: string[] };

/**
 * What may be a number a double cannot hold: many digits or a huge exponent, standing alone. A
 * run of digits inside a word, a UUID or a quoted text is none, and costs no second parse.
 */
const CANDIDATE =
    /(?<![\w."'-])-?\.?(?:\d[\d.]{15,}(?:e[+-]?\d+)?|\d[\d.]*e[+-]?\d{3,})(?![\w."'-])/giu;

function isJson(text: string): boolean {
    try {
        JSON.parse(text);

        return true;
    } catch {
        return false;
    }
}

function scalarsOfJson(text: string): Scalars {
    const found: Scalars = { numbers: [], said: [] };

    visitJson(text, {
        onObjectProperty: (name) => {
            found.said.push(name);
        },
        onLiteralValue: (value: unknown, at, length) => {
            found.said.push(String(value));

            if (typeof value === 'number') {
                found.numbers.push({ at, literal: text.slice(at, at + length) });
            }
        },
    });

    return found;
}

function scalarsOfYaml(text: string): Scalars {
    const found: Scalars = { numbers: [], said: [] };

    visitYaml(parseDocument(text, { logLevel: 'error' }), (_key, node) => {
        if (!isScalar(node)) {
            return;
        }

        found.said.push(String(node.value));

        if (node.type === 'PLAIN' && typeof node.value === 'number') {
            found.numbers.push({ at: Number(node.range?.[0]), literal: String(node.source) });
        }
    });

    return found;
}

/** Whether a text holds anything written as a number a double would change. */
function holdsCandidate(text: string): boolean {
    for (const [found] of text.matchAll(CANDIDATE)) {
        if (!isExactNumber(found)) {
            return true;
        }
    }

    return false;
}

/**
 * The numbers of a JSON or YAML text that a parser would change, in the order they are written,
 * with all the text says; none of either when there is no such number.
 */
export function lossyNumbersOf(text: string): Scalars {
    if (!holdsCandidate(text)) {
        return { numbers: [], said: [] };
    }

    const { numbers, said } = isJson(text) ? scalarsOfJson(text) : scalarsOfYaml(text);

    return { numbers: numbers.filter(({ literal }) => !isExactNumber(literal)), said };
}
