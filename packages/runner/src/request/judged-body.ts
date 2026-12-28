import { bodyTextOf, type HttpResponse, type ResponseBody } from '@mandor/schema';

import { nestsTooDeep } from '@mandor/validate';

import { storedText, type Unread } from './stored-text.js';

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

/** Why a body on disk could not be read back to be judged. */
const UNREAD_NOTES: Record<Unread, string> = {
    'too-large': 'The body is too large to be judged.',
    gone: 'The body went to disk and its file cannot be read.',
    'not-text': 'The body is not text.',
};

/** A body on disk, read back from the folder it was filed under; with none, it cannot be. */
async function readBack(
    root: string | undefined,
    body: Extract<ResponseBody, { kind: 'stored' }>,
): Promise<Judged> {
    const read = root === undefined ? null : await storedText(root, body);

    if (read === null) {
        return { unchecked: UNREAD_NOTES.gone };
    }

    return 'text' in read ? judgedText(read.text) : { unchecked: UNREAD_NOTES[read.unread] };
}

/** The body of an answer as it can be judged: an empty one, its value, or why it has none. */
export async function judgedAnswer(
    response: HttpResponse,
    root: string | undefined,
): Promise<Judged> {
    const { body } = response;

    if (body === null) {
        return { empty: true };
    }

    if (body.kind === 'stored') {
        return readBack(root, body);
    }

    const text = bodyTextOf(response);

    return text === undefined ? { unchecked: UNREAD_NOTES['not-text'] } : judgedText(text);
}
