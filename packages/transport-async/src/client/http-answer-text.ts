/** The most of the body of a refusal that is kept. */
export const ANSWER_BODY_BYTES = 8 * 1024;

export type HttpAnswer = {
    status: number;
    statusText?: string | undefined;
    /** Each header as `name: value`, in the order it came. */
    headers: readonly string[];
    body: string;
};

/** An HTTP answer as one text, read the way it travelled: status, headers, start of the body. */
export function httpAnswerText({ status, statusText, headers, body }: HttpAnswer): string {
    const head = [`HTTP ${String(status)} ${statusText ?? ''}`.trimEnd(), ...headers];
    const kept = boundedAnswer(body);

    return (kept === '' ? head : [...head, '', kept]).join('\n');
}

/** What a server said, cut where the cap falls. */
export function boundedAnswer(body: string): string {
    if (Buffer.byteLength(body) <= ANSWER_BODY_BYTES) {
        return body;
    }

    return `${Buffer.from(body).subarray(0, ANSWER_BODY_BYTES).toString()}…`;
}
