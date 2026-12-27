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

/** The values that hold others, out of a list of them. */
function containersIn(values: readonly unknown[]): object[] {
    return values.filter((value): value is object => typeof value === 'object' && value !== null);
}

/** The same ceiling for a value already parsed, walked level by level so nothing overflows. */
export function valueNestsTooDeep(value: unknown): boolean {
    let level = containersIn([value]);

    for (let depth = 0; level.length > 0; depth += 1) {
        if (depth === MAX_NESTING) {
            return true;
        }

        level = containersIn(level.flatMap((container): unknown[] => Object.values(container)));
    }

    return false;
}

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
