import { graphqlErrorsOf } from '@mandor/graphql';
import {
    bodyTextOf,
    type HttpResponse,
    type ResponseBody,
    type SendableBody,
} from '@mandor/schema';

import { storedText, type Unread } from './stored-text.js';

type Stored = Extract<ResponseBody, { kind: 'stored' }>;

/** What a GraphQL answer says of itself beside its status: its errors, or that nobody read it. */
type GraphqlVerdict = Pick<HttpResponse, 'graphqlErrors' | 'graphqlUninspected'>;

function errorsIn(text: string): GraphqlVerdict {
    const errors = graphqlErrorsOf(text);

    return errors === null ? {} : { graphqlErrors: errors };
}

const UNREAD_VERDICTS: Record<Unread, GraphqlVerdict> = {
    'too-large': { graphqlUninspected: true },
    gone: { graphqlUninspected: true },
    'not-text': {},
};

/**
 * A body past what is read back, or a file that is gone, was not checked; one that is not text has
 * no `errors` to find, as an inline body that is not text has none.
 */
async function storedVerdict(root: string, body: Stored): Promise<GraphqlVerdict> {
    const read = await storedText(root, body);

    if ('text' in read) {
        return errorsIn(read.text);
    }

    return UNREAD_VERDICTS[read.unread];
}

/**
 * What a GraphQL server said inside its 200: it answers a failed operation with one, so the
 * status cannot tell, and the `errors` of the body can. Only a body sent as GraphQL is read, and
 * only when it reads as text in the charset its type declares. A body too big to read is marked
 * so, never passed as clean; a file that cannot be read does not throw, because the answer came.
 */
export async function graphqlVerdictOf(
    root: string,
    answer: Pick<HttpResponse, 'body' | 'headers'>,
    sent: SendableBody['type'],
): Promise<GraphqlVerdict> {
    const { body } = answer;

    if (sent !== 'graphql' || body === null) {
        return {};
    }

    if (body.kind === 'stored') {
        return storedVerdict(root, body);
    }

    const text = bodyTextOf(answer);

    return text === undefined ? {} : errorsIn(text);
}
