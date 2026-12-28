import type { FiledDoc } from '@mandor/schema';
import type { SearchEntry } from '@mandor/shell';

import { docResource } from './doc-resource.js';

/** The searchable envelope of the docs: one entry per doc, in reading order, named by its title. */
export function docEntries(
    docs: readonly FiledDoc[],
    origin: string,
    workspaceId: string,
): SearchEntry[] {
    return docs.map((doc) => ({
        name: doc.title,
        resource: docResource(origin, workspaceId, doc.name),
        source: 'doc' as const,
        tags: [],
        trail: doc.folder.join(' / '),
    }));
}
