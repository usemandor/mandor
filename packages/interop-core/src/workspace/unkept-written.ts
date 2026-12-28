import { readQueryText } from '@mandor/schema';

import { writtenAddressOf } from '../export/written-address.js';
import { exactJsonOf } from '../format/exact-json.js';
import { exactJsonText } from '../format/exact-json-text.js';
import type { Line, Parts } from './unkept-rows.js';

/** What of a request and its saved answers says how it is written. */
type Written = Pick<Parts, 'query' | 'body'> & {
    url: string;
    examples: readonly { contentType: string; body: string }[];
};

/** The bodies whose fields are sent one by one. */
const SENDS_FIELDS: ReadonlySet<string> = new Set(['urlencoded', 'form']);

/** Each string of a JSON text, or the spaces between its words. */
const STRING_OR_SPACES = /("(?:[^"\\]|\\.)*")|\s+/gu;

/** Whether a name comes again after another one: a document says each name once, values together. */
export function holdsNameApart({ url, query, body }: Written): boolean {
    const written = writtenAddressOf(url).pairs.map(({ key }) => ({
        key: readQueryText(key),
        enabled: true,
    }));
    const fields = SENDS_FIELDS.has(body.type) ? body.fields : [];

    return [[...written, ...query], fields].some(comesAgain);
}

function comesAgain(lines: readonly Pick<Line, 'key' | 'enabled'>[]): boolean {
    const names = lines.filter(({ key, enabled }) => enabled && key !== '').map(({ key }) => key);

    return names.some((name, at) => names.indexOf(name) < at && names[at - 1] !== name);
}

/**
 * Whether a JSON body, sent or answered, says a value that is written again as another text, as
 * `2.50` or a key twice. Spaces do not count, and a text that is no JSON is not told here.
 */
export function holdsRewrittenBody({ body, examples }: Written): boolean {
    const sent = [body].filter(({ type }) => type === 'json').map(({ content }) => content);
    const answered = examples
        .filter(({ contentType }) => /json/iu.test(contentType))
        .map((example) => example.body);

    return [...sent, ...answered].some(isRewritten);
}

function isRewritten(text: string): boolean {
    const value = exactJsonOf(text);

    return value !== undefined && spaceless(exactJsonText(value)) !== spaceless(text);
}

function spaceless(text: string): string {
    return text.replace(STRING_OR_SPACES, '$1');
}
