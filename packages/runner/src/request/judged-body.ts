import { nestsTooDeep } from '@mandor/validate';

/** What a schema judges, or why the body cannot be judged. */
export type Judged = { value: unknown; note?: string } | { unchecked: string } | { empty: true };

const NOT_JSON = 'The body is not JSON: it was judged as a string.';

/** A body as the app compares it: JSON when it is, else the text itself. */
export function judgedText(data: string): Judged {
    const text = data.replace(/^\u{FEFF}/u, '');

    if (text.trim() === '') {
        return { empty: true };
    }

    if (nestsTooDeep(text)) {
        return { unchecked: 'The body nests too deep to be judged.' };
    }

    try {
        return { value: JSON.parse(text) as unknown };
    } catch {
        return { value: text, note: NOT_JSON };
    }
}
