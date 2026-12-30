import { withJsonAsText } from './json-text.js';
import { laidOut } from './schema-layout.js';

type Sent = Record<string, unknown>;

function isRecord(value: unknown): value is Sent {
    return typeof value === 'object' && value !== null;
}

/** `holder` with the text under `key` laid out; whatever else it holds stays as it came. */
function withTextLaidOut<T extends Sent>(holder: T, key: string): T {
    const text = holder[key];

    return typeof text === 'string' ? { ...holder, [key]: laidOut(text) } : holder;
}

/** Only a body of type json: one of text or xml is kept as written. */
function laidOutBody(body: unknown): unknown {
    return isRecord(body) && body['type'] === 'json' ? withTextLaidOut(body, 'content') : body;
}

function laidOutGraphql(graphql: unknown): unknown {
    return isRecord(graphql) ? withTextLaidOut(graphql, 'variables') : graphql;
}

/** The blocks of a request, or of what an example changes of one, that hold JSON as text. */
const BLOCKS = [
    ['body', laidOutBody],
    ['graphql', laidOutGraphql],
] as const;

/** What was sent with its JSON body and its GraphQL variables laid out. */
export function withBlocksLaidOut<T extends Sent>(sent: T): T {
    const written = BLOCKS.flatMap(([key, layout]) =>
        sent[key] === undefined ? [] : [[key, layout(sent[key])] as const],
    );

    return { ...sent, ...Object.fromEntries(written) };
}

/** A message sent with its payload laid out, when the message is one of JSON. */
export function withPayloadLaidOut<T extends Sent>(sent: T, payloadType: unknown): T {
    if ((payloadType ?? 'json') !== 'json') {
        return sent;
    }

    return withTextLaidOut(sent, 'payload');
}

/** A payload sent as the JSON itself as its text, when the message is one of JSON. */
export function withPayloadAsText<T extends Sent>(sent: T, payloadType: unknown): T {
    const type = typeof payloadType === 'string' ? payloadType : 'json';
    const refused = `A "${type}" payload is text: send it as a string.`;

    return withJsonAsText(sent, 'payload', type === 'json', refused);
}

/** What was sent of an example laid out: what it sends, and its response when that is JSON. */
export function laidOutExample<T extends Sent>(sent: T, contentType: string): T {
    const request = sent['request'];
    const next = isRecord(request) ? { ...sent, request: withBlocksLaidOut(request) } : sent;

    return /json/iu.test(contentType) ? withTextLaidOut(next, 'body') : next;
}
