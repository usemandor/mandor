import type {
    WorkspaceData,
    WorkspaceFolderNode,
    WorkspaceFolderSettings,
} from '@mandor/interop-core';
import type { CollectionItem, Connection } from '@mandor/schema';

import { type NamedParts, withNamed } from './named-parts.js';

/** The parts of a workspace a delivery may leave out, in the order they are taken out. */
export const PARTS = ['scripts', 'examples', 'docs', 'environments', 'variables'] as const;

export type Part = (typeof PARTS)[number];

/** How a delivery differs from the workspace it is taken from. */
export type Tailoring = {
    /** Replaces the name of the document; null keeps the workspace's own. */
    title: string | null;
    /** Replaces its version; null keeps the one the format always writes. */
    version: string | null;
    /** The only connections, docs and environments that come out, by name or id. */
    named: NamedParts;
    /** The parts that do not come out. */
    without: readonly Part[];
    /** Writes the values into the texts, before anything is left out. */
    written?: (data: WorkspaceData) => WorkspaceData;
};

/** Every level of the tree, the leaves first, each one changed by what is asked of a level. */
function inLevels(
    data: WorkspaceData,
    change: (level: WorkspaceFolderNode) => WorkspaceFolderNode,
): WorkspaceData {
    const walk = (level: WorkspaceFolderNode): WorkspaceFolderNode =>
        change({ ...level, folders: level.folders.map(walk) });

    return { ...data, collections: data.collections.map(walk) };
}

/** The keys of a body that are left, as the item kept them. */
function bodyWithout(item: CollectionItem, dropped: ReadonlySet<string>): CollectionItem {
    return {
        ...item,
        body: Object.fromEntries(Object.entries(item.body).filter(([key]) => !dropped.has(key))),
    };
}

function settingsWith(
    level: WorkspaceFolderNode,
    settings: Partial<WorkspaceFolderSettings>,
): WorkspaceFolderNode {
    return { ...level, settings: { ...level.settings, ...settings } };
}

function withoutScripts(data: WorkspaceData): WorkspaceData {
    const scripts = new Set(['scripts']);
    const connection = (each: Connection): Connection => ({ ...each, scripts: undefined });
    const cleaned = inLevels(data, (level) => ({
        ...settingsWith(level, { scripts: undefined }),
        items: level.items.map((item) => bodyWithout(item, scripts)),
    }));

    return { ...cleaned, connections: data.connections.map(connection) };
}

function withoutExamples(data: WorkspaceData): WorkspaceData {
    const examples = new Set(['examples']);

    return inLevels(data, (level) => ({
        ...level,
        items: level.items.map((item) => bodyWithout(item, examples)),
    }));
}

function withoutEnvironments(data: WorkspaceData): WorkspaceData {
    return { ...data, environments: [], connectionEnvironments: [] };
}

function withoutVariables(data: WorkspaceData): WorkspaceData {
    return { ...inLevels(data, (level) => settingsWith(level, { variables: [] })), globals: [] };
}

/** Each part of the delivery that can be left out, and what leaving it out does to the data. */
const WITHOUT: Readonly<Record<Part, (data: WorkspaceData) => WorkspaceData>> = {
    scripts: withoutScripts,
    examples: withoutExamples,
    docs: (data) => ({ ...data, docs: [] }),
    environments: withoutEnvironments,
    variables: withoutVariables,
};

/**
 * The workspace as a delivery to somebody else wants it: its own title and version, only what is
 * named of its parts, and none of the parts left out. Pure: it reads nothing and changes
 * nothing of what it is handed.
 */
export function tailorData(data: WorkspaceData, asked: Tailoring): WorkspaceData {
    const titled: WorkspaceData = {
        ...data,
        name: asked.title ?? data.name,
        version: asked.version ?? data.version,
    };
    const only = (asked.written ?? ((same) => same))(withNamed(titled, asked.named));

    return PARTS.filter((part) => asked.without.includes(part)).reduce(
        (tailored, part) => WITHOUT[part](tailored),
        only,
    );
}
