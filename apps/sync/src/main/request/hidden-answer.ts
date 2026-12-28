import { answerRedactor, hiddenBody } from '@mandor/runner';
import { failure, success, type Result } from '@mandor/ipc';
import { httpResponseSchema, type HttpResponse } from '@mandor/schema';

type Hide = (text: string) => string;
type Cookie = HttpResponse['cookies'][number];

function hiddenCookie(cookie: Cookie, hide: Hide): Cookie {
    return {
        ...cookie,
        ...(cookie.domain !== undefined && { domain: hide(cookie.domain) }),
        ...(cookie.path !== undefined && { path: hide(cookie.path) }),
        value: hide(cookie.value),
    };
}

/**
 * The answer of a server with every secret of the session hidden, of any length and however the
 * server wrote it back, before it is kept in a file others read. Only what the server could have
 * echoed changes: a status, the name of a header or the kind of a body still have to mean the same.
 */
export function hideAnswer(raw: unknown): Result<HttpResponse> {
    const input = httpResponseSchema.safeParse(raw);

    if (!input.success) {
        return failure('bad-request', input.error.message);
    }

    const hide = answerRedactor();
    const response = input.data;
    const { body, headers } = hiddenBody(response, hide);

    return success({
        ...response,
        body,
        cookies: response.cookies.map((cookie) => hiddenCookie(cookie, hide)),
        headers: headers.map(([name, value]) => [name, hide(value)]),
        statusText: hide(response.statusText),
    });
}
