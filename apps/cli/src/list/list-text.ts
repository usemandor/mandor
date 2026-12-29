import type { Output } from '../cli/cli-io.js';
import { APP_LABELS } from '../repos/app-names.js';
import type { ListedNode, ListedOrigin, ListedWorkspace } from './listing.js';

/** One line of the tree and the lines under it. */
type Branch = { text: string; children: readonly Branch[] };

/** The guides of a branch: before its own line, and before the lines of what it holds. */
const GUIDES = {
    middle: { own: '├─ ', under: '│  ' },
    last: { own: '└─ ', under: '   ' },
};

function branchLines(branch: Branch, prefix: string, last: boolean, output: Output): string[] {
    const guide = last ? GUIDES.last : GUIDES.middle;
    const own = `${output.paint('dim', `${prefix}${guide.own}`)}${branch.text}`;

    return [own, ...childLines(branch.children, `${prefix}${guide.under}`, output)];
}

function childLines(children: readonly Branch[], prefix: string, output: Output): string[] {
    return children.flatMap((child, index) =>
        branchLines(child, prefix, index === children.length - 1, output),
    );
}

/** What a request wears after its id: its tags, as `mandor run --tags` takes them. */
function tagsText(node: ListedNode, output: Output): string {
    if (node.tags === undefined) {
        return '';
    }

    return `  ${output.paint('dim', node.tags.map((tag) => `#${tag}`).join(' '))}`;
}

/** The nodes side by side, their methods padded to the longest so their names line up. */
function nodeBranches(nodes: readonly ListedNode[], output: Output): Branch[] {
    const width = Math.max(0, ...nodes.map((node) => node.mark?.length ?? 0));

    return nodes.map((node) => {
        const mark =
            node.mark === undefined ? '' : `${output.paint('bold', node.mark.padEnd(width))} `;
        const id = output.paint('dim', node.id);

        return {
            text: `${mark}${node.name}  ${id}${tagsText(node, output)}`,
            children: nodeBranches(node.children ?? [], output),
        };
    });
}

/** The models or shared responses of a workspace under one branch, by the names they are called. */
function namedBranches(head: string, names: readonly string[], output: Output): Branch[] {
    if (names.length === 0) {
        return [];
    }

    const children = names.map((name) => ({ text: name, children: [] }));

    return [{ text: output.paint('dim', head), children }];
}

function workspaceBranch(workspace: ListedWorkspace, output: Output): Branch {
    const app = output.paint('dim', `(${APP_LABELS[workspace.app]})`);
    const id = output.paint('dim', workspace.id);

    return {
        text: `${output.paint('bold', workspace.name)} ${app}  ${id}`,
        children: [
            ...nodeBranches(workspace.collections, output),
            ...namedBranches('Models', workspace.models ?? [], output),
            ...namedBranches('Shared responses', workspace.responses ?? [], output),
        ],
    };
}

/**
 * The listing as a tree drawn with guides: each origin, its workspaces, and what each one holds,
 * with the id `mandor run --id` takes and the tags `--tags` picks by.
 */
export function listText(origins: readonly ListedOrigin[], output: Output): string {
    const lines = origins.flatMap((origin) => [
        output.paint('bold', origin.origin),
        ...childLines(
            origin.workspaces.map((workspace) => workspaceBranch(workspace, output)),
            '',
            output,
        ),
    ]);

    if (lines.length === 0) {
        return 'No workspace yet.\n';
    }

    return `${lines.join('\n')}\n`;
}
