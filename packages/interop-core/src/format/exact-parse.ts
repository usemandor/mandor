import { ExactNumber } from './exact-number.js';
import { maskNumbers } from './exact-numbers.js';

/**
 * `JSON.parse`, each number a double cannot hold read as the digits it is written with. It
 * refuses what `JSON.parse` refuses; `seenKey` is told every key.
 */
export function exactParse(text: string, seenKey?: (key: string) => void): unknown {
    function read(key: string, value: unknown): unknown {
        seenKey?.(key);

        return value;
    }

    // What is no JSON is refused before a mask could make it one.
    const plain: unknown = JSON.parse(text, seenKey === undefined ? undefined : read);
    const mask = maskNumbers(text);

    if (mask.text === text) {
        return plain;
    }

    return JSON.parse(mask.text, (_key, value: unknown) => {
        const literal = typeof value === 'number' ? mask.literalOf(value) : undefined;

        return literal === undefined ? value : new ExactNumber(literal);
    }) as unknown;
}
