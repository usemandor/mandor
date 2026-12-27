import { closedMarkdown } from '../markdown/closed-markdown.js';
import { linkEdits } from '../markdown/link-edits.js';
import { edited } from '../markdown/markdown-edits.js';
import { markdownTreeOf } from '../markdown/markdown-tree.js';
import { docSectionOf } from './doc-section.js';
import type { WorkspaceData } from './workspace-data.js';

/**
 * What a document says of itself: what the workspace says, and then each of its docs as a section,
 * in the order they come. The formats have one place for prose above the operations, this one,
 * and every viewer draws it as Markdown with its headings in the index. With no docs it is what
 * the workspace says, as it is written.
 */
export function documentDescriptionOf({
    description,
    docs,
}: Pick<WorkspaceData, 'description' | 'docs'>): string | undefined {
    if (docs.length === 0) {
        return description;
    }

    const sections = docs.map((doc, index) => docSectionOf(doc, index + 1));
    const said = [...openingOf(description), ...sections];

    return [...said.slice(0, -1).map(closedMarkdown), ...said.slice(-1)].join('\n\n');
}

/**
 * The workspace with what it says of itself. One that says nothing, and holds one collection of
 * its own name, is what an imported document becomes: that collection keeps its description.
 */
export function describedByItsCollection(workspace: WorkspaceData): WorkspaceData {
    const [only, ...others] = workspace.collections;
    const said = others.length === 0 && only?.name === workspace.name;
    const description = workspace.description ?? (said ? only.settings.description : undefined);

    return description === undefined ? workspace : { ...workspace, description };
}

/** What goes before the docs, with its links its own too: a doc could name one of them and take it. */
function openingOf(description = ''): string[] {
    const own = edited(description, linkEdits(markdownTreeOf(description), description)).trim();

    return own === '' ? [] : [own];
}
