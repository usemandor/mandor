import { visit } from 'jsonc-parser';

import { maskedTemplates } from '../template-mask/template-mask.js';
import { sentTokens } from '../wire-json/wire-json.js';

/** A number past the last one there is: it reads as `Infinity`, which no value written does. */
const UNKNOWN = '1e999';

function refuse(): never {
    throw new SyntaxError('The payload does not read.');
}

/**
 * The value a payload holds as it is written, or nothing while it does not read: its comments and
 * its trailing commas pass, as they do on the way out. A template written bare is a value only the
 * send knows, and reads as `Infinity`; one inside quotes is part of its text.
 */
export function draftValue(text: string): { value: unknown } | null {
    try {
        return { value: JSON.parse(text) as unknown };
    } catch {
        return writtenValue(text);
    }
}

function writtenValue(text: string): { value: unknown } | null {
    const masked = maskedTemplates(text);

    try {
        // It stops at the first error: megabytes of something else are not walked to their end.
        visit(masked, { onError: refuse }, { allowTrailingComma: true });

        return { value: JSON.parse(knownText(text, masked)) as unknown };
    } catch {
        return null;
    }
}

/** The JSON of a payload, with what is written in its texts and nothing known of the rest. */
function knownText(text: string, masked: string): string {
    return sentTokens(masked)
        .map((token) => {
            const written = text.slice(token.offset, token.offset + token.text.length);

            return written === token.text || written.startsWith('"') ? written : UNKNOWN;
        })
        .join('');
}
