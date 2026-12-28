import { docFolderId, docId } from './outline-ids.js';
import type { OutlineLoss, UnwrittenKinds } from './outline-kind.js';
import { nodeOf, type OutlineNode } from './outline-node.js';
import type { WorkspaceDoc } from './workspace-data.js';

/** What the format says of the docs: the kinds it has no place for and what it loses of each. */
export type DocOutlineRules = { unwritten: UnwrittenKinds; loss: OutlineLoss | undefined };

/** Docs in a row that share a folder at one depth, or a single doc outside any folder. */
type Run = { folder: string | undefined; docs: WorkspaceDoc[] };

/** The docs come in reading order, so a folder is the run of them that names it. */
function runsAt(docs: readonly WorkspaceDoc[], depth: number): Run[] {
    const runs: Run[] = [];

    for (const doc of docs) {
        const folder = doc.folder?.[depth];
        const last = runs.at(-1);

        if (folder !== undefined && last?.folder === folder) {
            last.docs.push(doc);
        } else {
            runs.push({ folder, docs: [doc] });
        }
    }

    return runs;
}

function docNode(doc: WorkspaceDoc, { unwritten, loss }: DocOutlineRules): OutlineNode {
    const unkept = loss === undefined ? {} : { unkept: [loss] };

    return nodeOf({ id: docId(doc), kind: 'doc', label: doc.title, ...unkept }, [], unwritten);
}

function runNodes(run: Run, depth: number, rules: DocOutlineRules): OutlineNode[] {
    const [first] = run.docs;

    if (run.folder === undefined || first === undefined) {
        return run.docs.map((doc) => docNode(doc, rules));
    }

    // A format that loses something of its docs has no folders for them either.
    const unkept = rules.loss === undefined ? {} : { unkept: ['docFoldersDropped' as const] };

    return [
        nodeOf(
            { id: docFolderId(first, depth), kind: 'docFolder', label: run.folder, ...unkept },
            docNodes(run.docs, rules, depth + 1),
            rules.unwritten,
        ),
    ];
}

/** The docs of a workspace as the export offers them, hung from their folders. */
export function docNodes(
    docs: readonly WorkspaceDoc[],
    rules: DocOutlineRules,
    depth = 0,
): OutlineNode[] {
    return runsAt(docs, depth).flatMap((run) => runNodes(run, depth, rules));
}
