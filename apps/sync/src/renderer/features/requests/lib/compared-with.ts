import { statusMatches, type HttpResponse, type ResponseExample } from '@mandor/schema';

import type {
    DocumentedComparison,
    DocumentedRow,
} from '../../../response/documented/documented-responses.js';
import { compareExample } from './compare/compare-example.js';
import { diffTextsOf } from './compare/diff-texts.js';
import { textOfResponse } from './example-of.js';

/** What was read of each answer that came, by the response it was set against. */
const READ = new WeakMap<HttpResponse, WeakMap<ResponseExample, DocumentedComparison>>();

/**
 * Whether a response taken from above stands for the answer that came: its status covers it and
 * the request did not set it aside. It reads no text.
 */
export function standsFor(row: DocumentedRow, response: HttpResponse): boolean {
    return !row.off && statusMatches(row.example.status, response.status);
}

/**
 * The answer that came set against a response that stands for it. Both texts are read whole, so
 * a pair is read once and kept as long as the answer is.
 */
export function comparedWith(row: DocumentedRow, response: HttpResponse): DocumentedComparison {
    const read = READ.get(response) ?? new WeakMap<ResponseExample, DocumentedComparison>();
    const compared = read.get(row.example) ?? readAgainst(row, response);

    READ.set(response, read.set(row.example, compared));

    return compared;
}

function readAgainst(row: DocumentedRow, response: HttpResponse): DocumentedComparison {
    const comparison = compareExample(row.example, response);
    const texts = diffTextsOf(row.example.body, textOfResponse(response), comparison.json);

    return {
        expected: texts.expected,
        language: comparison.json ? 'jsonc' : row.language,
        received: texts.received,
        same: !comparison.valuesDiffer,
        status: response.status,
        statusText: response.statusText,
        unread: comparison.unread,
    };
}
