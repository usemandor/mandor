import { recordAt, textAt } from '@mandor/interop-core';

const COMPONENT = '#/components/responses/';

/** The keys of `responses` whose examples carry another status. */
const STATUS_OF_KEY: Readonly<Record<string, string>> = { default: '' };

/** A segment of a JSON pointer, unescaped. */
function segmentOf(pointer: string): string {
    return pointer.replaceAll('~1', '/').replaceAll('~0', '~');
}

/**
 * The component each response of an operation is written as, by the status its examples carry:
 * `default` is the empty one. Nothing when none names one.
 */
export function componentResponsesOf(
    written: Record<string, unknown>,
): Record<string, string> | undefined {
    const responses = recordAt(written, 'responses');
    const named = Object.keys(responses).flatMap((key) => {
        const reference = textAt(recordAt(responses, key), '$ref') ?? '';

        return reference.startsWith(COMPONENT)
            ? [[STATUS_OF_KEY[key] ?? key, segmentOf(reference.slice(COMPONENT.length))] as const]
            : [];
    });

    return named.length === 0 ? undefined : Object.fromEntries(named);
}
