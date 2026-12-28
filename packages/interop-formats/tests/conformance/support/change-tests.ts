import type { Change } from './keyed-differences.js';
import type { ChangeTest } from './loss-path.js';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A difference where the entry that went held `value` at `field`. */
export function wentWith(field: string, value: unknown): ChangeTest {
    return ({ was }: Change) => isRecord(was) && was[field] === value;
}

/** A difference where the entry that came holds `value` at `field`. */
export function cameWith(field: string, value: unknown): ChangeTest {
    return ({ now }: Change) => isRecord(now) && now[field] === value;
}

/** The names of the headers a side holds: one row, or a list of them. */
function headerNamesOf(side: unknown): string[] {
    return [side]
        .flat()
        .flatMap((entry) =>
            isRecord(entry) && typeof entry['name'] === 'string' ? [entry['name']] : [],
        );
}

/** A difference where what went held a header named `name`, whatever its case. */
export function headerWent(name: string): ChangeTest {
    return ({ was }: Change) => headerNamesOf(was).some((each) => each.toLowerCase() === name);
}

/** A difference where what came holds a header named `name`, whatever its case. */
export function headerCame(name: string): ChangeTest {
    return ({ now }: Change) => headerNamesOf(now).some((each) => each.toLowerCase() === name);
}

/** The names of the responses the levels of the sample hand down. */
const HANDED_DOWN: ReadonlySet<unknown> = new Set(['SinSesion', 'Prohibido', 'NoEsta', 'Caido']);

/** A difference where all that came are responses a level of the sample hands down. */
export function cameDownFromALevel({ was, now }: Change): boolean {
    return (
        was === undefined &&
        [now].flat().every((entry) => isRecord(entry) && HANDED_DOWN.has(entry['name']))
    );
}
