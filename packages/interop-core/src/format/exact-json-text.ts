import { isRecord } from '../ir/is-record.js';
import { ExactNumber } from './exact-number.js';

/** How a level of the document is written: its indent, and the margin it already stands at. */
type Level = { indent: string; margin: string };

/** `JSON.stringify` with the long numbers written as numbers; `indent` is its third argument. */
export function exactJsonText(value: unknown, indent = ''): string {
    return written(value, { indent, margin: '' }) ?? 'null';
}

function written(value: unknown, level: Level): string | undefined {
    if (value instanceof ExactNumber) {
        return value.literal;
    }

    const inner = { indent: level.indent, margin: `${level.margin}${level.indent}` };

    if (Array.isArray(value)) {
        const items = value.map((each) => written(each, inner) ?? 'null');

        return enclosed(['[', ']'], items, level);
    }

    if (!isRecord(value)) {
        return JSON.stringify(value);
    }

    return enclosed(['{', '}'], entriesOf(value, inner), level);
}

/** Each key with its value; one with nothing to say is left out, as `JSON.stringify` does. */
function entriesOf(value: Record<string, unknown>, level: Level): string[] {
    const colon = level.indent === '' ? ':' : ': ';

    return Object.entries(value).flatMap(([key, each]) => {
        const said = written(each, level);

        return said === undefined ? [] : [`${JSON.stringify(key)}${colon}${said}`];
    });
}

function enclosed(
    [open, close]: readonly [string, string],
    parts: readonly string[],
    { indent, margin }: Level,
): string {
    if (parts.length === 0 || indent === '') {
        return `${open}${parts.join(',')}${close}`;
    }

    const line = `\n${margin}${indent}`;

    return `${open}${line}${parts.join(`,${line}`)}\n${margin}${close}`;
}
