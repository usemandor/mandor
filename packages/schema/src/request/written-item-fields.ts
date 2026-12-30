import { withResponseRefs } from '../named-response/shared-entry.js';
import { withExamplesApart } from './example-keys.js';
import { withFileIds } from './with-file-ids.js';

/**
 * The fields of a request or a message as its file reads once an import has written them: each
 * example under a name of its own, a shared response as its name alone and an id on each file. What
 * an import hashes and what it writes are both this, so the next one finds them alike.
 */
export function writtenItemFields(fields: Record<string, unknown>): Record<string, unknown> {
    const { body } = withResponseRefs({ body: withExamplesApart(fields) });

    return withFileIds(body);
}
