import { statusMatches, type HttpResponse } from '@mandor/schema';

import type {
    DocumentedComparison,
    DocumentedRow,
} from '../../../response/documented/documented-responses.js';
import { compareExample } from './compare/compare-example.js';
import { diffTextsOf } from './compare/diff-texts.js';
import { textOfResponse } from './example-of.js';

/**
 * The answer that came set against a response taken from above, when it stands for it: its
 * status covers the one that came and the request did not set it aside.
 */
export function comparedWith(
    row: DocumentedRow,
    response: HttpResponse,
): Omit<DocumentedComparison, 'onAccept'> | undefined {
    if (row.off || !statusMatches(row.example.status, response.status)) {
        return undefined;
    }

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
