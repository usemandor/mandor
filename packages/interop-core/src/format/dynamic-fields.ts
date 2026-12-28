import { isEscaped } from '@mandor/schema';
import { POSTMAN_DYNAMIC_NAMES } from '@mandor/vars';

import { isRecord } from '../ir/is-record.js';
import { degradation, type Degradation } from '../resource/degradation.js';

const DYNAMIC = /\{\{(\$[A-Za-z]\w*)\}\}/g;

/**
 * The fields of a resource with their dynamic variables mapped, but not the scripts: those are
 * text. Every `{{$name}}` inside strings, arrays and plain objects is rewritten; a name Mandor does
 * not know stays as it is, and is noted once, in order of appearance.
 */
export function withDynamicFields<Fields extends Record<string, unknown>>(
    fields: Fields,
): {
    fields: Fields;
    notes: Degradation[];
} {
    const { scripts, ...rest } = fields;
    const unsupported: string[] = [];
    const value = rewrittenRecord(rest, unsupported);

    return {
        // A rewrite changes what a text says and never the shape around it.
        fields: (scripts === undefined ? value : { ...value, scripts }) as Fields,
        notes: unsupported.map((name) => degradation('dynamicVariableUnsupported', { name })),
    };
}

/** The reference to the dynamic variable that answers a name of another client, when one does. */
export function mandorDynamic(name: string): string | undefined {
    const own = POSTMAN_DYNAMIC_NAMES.get(name);

    return own === undefined ? undefined : `{{${own}}}`;
}

function rewritten(value: unknown, unsupported: string[]): unknown {
    if (typeof value === 'string') {
        return value.replace(DYNAMIC, (whole, name: string) => {
            return mandorDynamic(name) ?? noted(whole, name, unsupported);
        });
    }

    if (Array.isArray(value)) {
        return value.map((each) => rewritten(each, unsupported));
    }

    if (isRecord(value)) {
        return rewrittenRecord(value, unsupported);
    }

    return value;
}

function rewrittenRecord(
    record: Record<string, unknown>,
    unsupported: string[],
): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(record).map(([key, each]) => [key, rewritten(each, unsupported)]),
    );
}

function noted(whole: string, name: string, unsupported: string[]): string {
    if (!unsupported.includes(name)) {
        unsupported.push(name);
    }

    return whole;
}

/** What is text of its own, which keeps the names it was written with. */
const SCRIPT_KEYS = new Set(['scripts', 'event']);

/** A document of Postman or Bruno with the dynamic variables under the names they know. */
export function withTheirDynamics<T>(value: T): T {
    return theirs(value) as T;
}

function theirs(value: unknown): unknown {
    if (typeof value === 'string') {
        // Braces a backslash keeps literal are text of the person's, not a name to translate.
        return value.replace(/\{\{\$uuid\}\}/g, (written, at: number) =>
            isEscaped(value, at) ? written : '{{$guid}}',
        );
    }

    if (Array.isArray(value)) {
        return value.map(theirs);
    }

    if (!isRecord(value)) {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value).map(([key, each]) => [
            key,
            SCRIPT_KEYS.has(key) ? each : theirs(each),
        ]),
    );
}
