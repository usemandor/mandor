import { laidOutJson, nestsTooDeep } from '@mandor/validate';

import { codePreferences } from './code-preferences.js';
import { jsoncSyntaxErrors } from './jsonc-diagnostics.js';

/**
 * The text laid out by the indent the editors type with, so a laid out payload reads as one. A
 * text that does not parse is left alone — laying it out would carry the error away from where the
 * person left it. A trailing comma is no such error: the layout keeps it where it was, and its
 * mark with it. A text nested past `MAX_NESTING` is left alone too.
 */
export function formattedJsonc(text: string): string | null {
    // The depth is asked first: reading the errors of a text that deep overflows the stack.
    if (nestsTooDeep(text) || jsoncSyntaxErrors(text).length > 0) {
        return null;
    }

    const { indentSize, indentWithTabs } = codePreferences();

    return laidOutJson(text, { size: indentSize, withTabs: indentWithTabs });
}
