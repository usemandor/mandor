import { docSectionOf } from './doc-section.js';
import type { WorkspaceData } from './workspace-data.js';

/**
 * What a document says of itself: what the workspace says, and then each of its docs as a section,
 * in the order they come. The formats have one place for prose above the operations, this one,
 * and every viewer draws it as Markdown with its headings in the index.
 */
export function documentDescriptionOf({
    description,
    docs,
}: Pick<WorkspaceData, 'description' | 'docs'>): string | undefined {
    const said = [...(description === undefined ? [] : [description]), ...docs.map(docSectionOf)];

    return said.length === 0 ? undefined : said.join('\n\n');
}
