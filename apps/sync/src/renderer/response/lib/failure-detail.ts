import type { ErrorCode } from '@mandor/ipc';

/** The failures whose words say it all: the message that came with them only repeats it. */
const SAID_WHOLE: ReadonlySet<string> = new Set<ErrorCode>(['request-no-url', 'request-url']);

/**
 * What goes under the words of a failed send: what the transport said, as it said it, and nothing
 * when it adds nothing to them.
 */
export function failureDetail(code: string, message: string | undefined): string {
    return SAID_WHOLE.has(code) ? '' : (message ?? '');
}
