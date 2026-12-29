import type { CollectionNode, Workspace } from '@mandor/schema';

import { UsageError } from '../cli/usage-error.js';
import { markedName } from './marked-name.js';

/** One place an address reaches in a tree: a node by its path, or the whole workspace (null). */
export type Placed = {
    path: string | null;
    nodes: CollectionNode[];
    /** The address by names that says this very node, a request after its method. */
    written?: string | undefined;
};

/** What the person wrote, and how it picks workspaces and the places of their trees. */
export type Address = {
    text: string;
    holds: (workspace: Workspace) => boolean;
    /** The places it reaches in the tree of a workspace it holds. */
    place: (nodes: readonly CollectionNode[], workspace: Workspace) => Placed[];
};

function whole(nodes: readonly CollectionNode[]): Placed[] {
    return [{ path: null, nodes: [...nodes] }];
}

function childrenOf(node: CollectionNode): CollectionNode[] {
    return 'children' in node ? node.children : [];
}

/**
 * What is left of an address once it goes through a name: '' when the name is all of it, null
 * when it does not go through it. Only a slash after the whole name ends one, so a name may hold
 * slashes of its own, as an imported `GET /orders/{id}` does.
 */
export function afterName(text: string, name: string): string | null {
    const rest = text.slice(name.length + 1);

    if (text === name) {
        return '';
    }

    return text.startsWith(`${name}/`) && rest !== '' ? rest : null;
}

/** A node an address reaches, and the names that lead to it. */
type Named = { node: CollectionNode; trail: string[] };

function markOf(node: CollectionNode): string | undefined {
    return 'mark' in node ? node.mark : undefined;
}

/** `afterName` for a request written after its method: `GET /a/:id`. */
function afterMarked(text: string, node: CollectionNode): string | null {
    const mark = markOf(node);

    if (mark === undefined || !text.startsWith(`${mark} `)) {
        return null;
    }

    return afterName(text.slice(mark.length).trimStart(), node.name);
}

/** The nodes reached through this one, when `rest` is what is left after its name. */
function through(node: CollectionNode, rest: string | null): Named[] {
    if (rest === null) {
        return [];
    }

    if (rest === '') {
        return [{ node, trail: [markedName(node.name, markOf(node))] }];
    }

    return nodesNamed(childrenOf(node), rest).map((found) => ({
        node: found.node,
        trail: [node.name, ...found.trail],
    }));
}

/**
 * The nodes the rest of an address reaches, a name each level: two siblings may share a name. A
 * name that really opens with a method wins over the method of another.
 */
function nodesNamed(nodes: readonly CollectionNode[], text: string): Named[] {
    const literal = nodes.flatMap((node) => through(node, afterName(text, node.name)));

    return literal.length > 0
        ? literal
        : nodes.flatMap((node) => through(node, afterMarked(text, node)));
}

function placesNamed(
    nodes: readonly CollectionNode[],
    workspace: Workspace,
    rest: string | null,
): Placed[] {
    if (rest === null) {
        return [];
    }

    if (rest === '') {
        return whole(nodes);
    }

    return nodesNamed(nodes, rest).map(({ node, trail }) => ({
        path: node.path,
        nodes: [node],
        written: [workspace.name, ...trail].join('/'),
    }));
}

function nodesWithPath(nodes: readonly CollectionNode[], path: string): CollectionNode[] {
    return nodes.flatMap((node) =>
        node.path === path ? [node] : nodesWithPath(childrenOf(node), path),
    );
}

/** No address: every workspace, whole. */
export const EVERY_WORKSPACE: Address = { text: '', holds: () => true, place: whole };

/**
 * An address by the names the app shows: `<workspace>/<collection>[/<folder>…][/<request>]`. Two
 * workspaces may both answer, as "Payments" and "Payments/EU" do: each is walked from its name.
 */
export function nameAddress(text: string): Address {
    if (text === '') {
        throw new UsageError(
            'Name what to reach: <workspace>/<collection>[/<folder>…][/<request>].',
        );
    }

    return {
        text,
        holds: (candidate) => afterName(text, candidate.name) !== null,
        place: (nodes, workspace) => placesNamed(nodes, workspace, afterName(text, workspace.name)),
    };
}

/**
 * An address by ids, as `mandor ls` prints them: the id of the workspace and the path of a node
 * under it. A path the tree does not show still reaches its place: the run says what is there.
 */
export function idAddress(text: string): Address {
    const [workspaceId, ...rest] = text.split('/');
    const path = rest.join('/');

    if (workspaceId === undefined || workspaceId === '') {
        throw new UsageError(`"${text}" is no id: write it as <workspace id>/<path>.`);
    }

    return {
        text,
        holds: (candidate) => candidate.id === workspaceId,
        place: (nodes) =>
            path === '' ? whole(nodes) : [{ path, nodes: nodesWithPath(nodes, path) }],
    };
}
