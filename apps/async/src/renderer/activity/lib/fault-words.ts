import type { useMessages } from '@mandor/i18n';
import { writtenSchemesOf } from '@mandor/schema';

import type { ConnectionFault } from '../activity-entry.js';

/** The sentence of a fault. The one about a scheme names those of the connection it happened to. */
export function faultWords(
    words: ReturnType<typeof useMessages<'errors'>>,
    { code, transport }: ConnectionFault,
): string {
    const schemes = transport === undefined ? '' : writtenSchemesOf(transport);

    return words(code, { schemes });
}
