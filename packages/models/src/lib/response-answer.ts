import type { ResponseRead } from '@mandor/ipc';

/** What a person writes of a shared response. */
export type ResponseAnswer = Omit<ResponseRead, 'name' | 'folder'>;

/** The optional keys of an answer said empty, which is how a write takes them out of the file. */
const BLANKS = {
    description: '',
    responseDescription: '',
    headers: [],
    cookies: [],
    schema: '',
};

/** What of a response read off disk tells which one it is, and is no part of its answer. */
const FILED: ReadonlySet<string> = new Set(['folder', 'name']);

export function answerOfRead(read: ResponseRead): ResponseAnswer {
    const answered = Object.entries(read).filter(([key]) => !FILED.has(key));

    return Object.fromEntries(answered) as ResponseAnswer;
}

/** The answer without the optional keys that say nothing, as its file would hold it. */
export function tidyAnswer(answer: ResponseAnswer): ResponseAnswer {
    const entries = Object.entries(answer).filter(
        ([key, value]) => !(key in BLANKS) || (value !== '' && value?.length !== 0),
    );

    return Object.fromEntries(entries) as ResponseAnswer;
}

/** The answer as a write sends it: what it no longer has is taken out, not left as it was. */
export function wholeAnswer(answer: ResponseAnswer): ResponseAnswer {
    return { ...BLANKS, ...answer };
}

/** What a shared response is born with. */
export const BLANK_ANSWER: ResponseAnswer = {
    status: '200',
    contentType: 'application/json',
    body: '',
};
