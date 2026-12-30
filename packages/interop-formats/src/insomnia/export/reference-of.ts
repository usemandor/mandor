import { isRecord, mandorDynamic } from '@mandor/interop-core';
import { isEscaped } from '@mandor/schema';

/** `{{name}}`, the way Mandor points at a variable, the dots of a nested one included. */
const REFERENCE = /\{\{([A-Za-z_][\w-]*(?:\.[\w-]+)*)\}\}/g;

/** The dynamic variables Insomnia has a tag of their own for; its `faker` one takes the rest. */
const TAGS = new Map([
    ['{{$uuid}}', "{% uuid 'v4' %}"],
    ['{{$timestamp}}', "{% now 'unix', '' %}"],
    ['{{$isoTimestamp}}', "{% now 'iso-8601', '' %}"],
]);

const DYNAMIC = /\{\{\$\w+\}\}/g;

/** A `{{$name}}` as the tag of Insomnia; one Mandor does not compute stays as written. */
function tagOf(written: string): string {
    // Another name of a built-in variable travels as that variable.
    const own = mandorDynamic(written.slice(2, -2));

    if (own === undefined) {
        return written;
    }

    return TAGS.get(own) ?? `{% faker '${own.slice(3, -2)}' %}`;
}

/**
 * Rewrites every reference to a variable inside strings, arrays and plain objects the way
 * Insomnia writes it: `{{ _.name }}`, which its environments answer.
 */
export function withInsomniaVariables<T>(value: T): T {
    return rewritten(value) as T;
}

/** A text with its references rewritten; braces a backslash keeps literal stay as written. */
function rewrittenText(text: string): string {
    const referenced = text.replace(REFERENCE, (written, name: string, at: number) =>
        isEscaped(text, at) ? written : `{{ _.${name} }}`,
    );

    return referenced.replace(DYNAMIC, (written, at: number) =>
        isEscaped(referenced, at) ? written : tagOf(written),
    );
}

function rewritten(value: unknown): unknown {
    if (typeof value === 'string') {
        return rewrittenText(value);
    }

    if (Array.isArray(value)) {
        return value.map(rewritten);
    }

    if (isRecord(value)) {
        return Object.fromEntries(
            Object.entries(value).map(([key, each]) => [key, rewritten(each)]),
        );
    }

    return value;
}
