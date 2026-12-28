import { z } from 'zod';

import { bodyOf } from './provider-answer.js';
import { withoutCredentials } from './without-credentials.js';

const messageSchema = z.object({ message: z.string().min(1) });

/** The two shapes servers outside the standard write most: `{message}` and `{error: {message}}`. */
const saidSchema = z.union([
    z.object({ error: messageSchema }).transform(({ error }) => error.message),
    messageSchema.transform(({ message }) => message),
]);

/** Where an answer sends the request, without its query. It is not followed: the secret stays. */
function redirectOf(response: Response): string | undefined {
    const location = response.headers.get('location');

    if (response.status < 300 || response.status >= 400 || location === null) {
        return undefined;
    }

    const [address = ''] = location.split(/[?#]/u);

    return `the endpoint redirects to ${withoutCredentials(address)}, which is not followed`;
}

/** A page says nothing one line can carry: its status says it all. */
function isPage(response: Response, text: string): boolean {
    return (
        response.headers.get('content-type')?.includes('text/html') === true || text.startsWith('<')
    );
}

/**
 * What a failed answer says where the standard asks for `{error: text}` and finds none: where it
 * redirects, the message it names, or else its text.
 */
export async function serverWordsOf(response: Response): Promise<string | undefined> {
    const redirect = redirectOf(response);

    if (redirect !== undefined) {
        return redirect;
    }

    const text = (await response.clone().text()).replace(/\s+/gu, ' ').trim();

    if (text === '' || isPage(response, text)) {
        return undefined;
    }

    const said = saidSchema.safeParse(await bodyOf(response));

    return said.success ? said.data : text;
}
