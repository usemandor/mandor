/**
 * How deep a JSON document may nest before it is shown as it came. Each level indents every line
 * inside it, so a laid out text grows with the square of the depth: two thousand levels, 4 KB,
 * come out as 16 MB, and twenty thousand overflow the stack of what reads them. No payload
 * anybody reads goes past a few dozen; at a hundred a chain of brackets lays out in 40 KB.
 */
export const MAX_NESTING = 100;

/** A string, a comment or one bracket: what stands inside the first two nests nothing. */
const STEPS = /"[^"\\\n]*(?:\\.[^"\\\n]*)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[[\]{}]/g;

const DEPTH_STEP: Partial<Record<string, number>> = { '[': 1, '{': 1, ']': -1, '}': -1 };

/** Whether a text opens more levels than `MAX_NESTING`, read without parsing it. */
export function nestsTooDeep(text: string): boolean {
    let depth = 0;

    for (const [token] of text.matchAll(STEPS)) {
        depth += DEPTH_STEP[token] ?? 0;

        if (depth > MAX_NESTING) {
            return true;
        }
    }

    return false;
}
