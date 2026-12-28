import { exactParse } from './exact-parse.js';

/**
 * The value a JSON text says, its long numbers held as written, or undefined when a document could
 * not say it exactly: no JSON reads the text, as one with a `{{var}}` in it; or it holds a key
 * called `__proto__`, which the readers of a document drop.
 */
export function exactJsonOf(text: string): unknown {
    const lost: string[] = [];

    try {
        const value = exactParse(text, (key) => {
            if (key === '__proto__') {
                lost.push(key);
            }
        });

        return lost.length === 0 ? value : undefined;
    } catch {
        return undefined;
    }
}
