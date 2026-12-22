import type {
    WorkspaceData,
    WorkspaceFolderNode,
    WorkspaceFolderSettings,
} from '@mandor/interop-core';
import type { CollectionItem, Connection, Environment } from '@mandor/schema';

import { UsageError } from '../cli/usage-error.js';

/** The parts of a workspace a delivery may leave out, in the order they are taken out. */
export const PARTS = ['scripts', 'examples', 'docs', 'environments', 'variables'] as const;

export type Part = (typeof PARTS)[number];

/** How a delivery differs from the workspace it is taken from. */
export type Tailoring = {
    /** Replaces the name of the document; null keeps the workspace's own. */
    title: string | null;
    /** Replaces its version; null keeps the one the format always writes. */
    version: string | null;
    /** The only environments that come out, by name or id; empty keeps them all. */
    envs: readonly string[];
    /** The parts that do not come out. */
    without: readonly Part[];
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

/** Whether an environment is one of those asked for, by its name or by its id. */
function isAsked(environment: Environment, asked: readonly string[]): boolean {
    return asked.includes(environment.name) || asked.includes(environment.id);
}

/** The environments that stay: only the asked ones, and a name nobody holds is an error that lists them. */
function withEnvs(data: WorkspaceData, asked: readonly string[]): WorkspaceData {
    if (asked.length === 0) {
        return data;
    }

    const unknown = asked.filter(
        (name) => !data.environments.some((each) => isAsked(each, [name])),
    );

    if (unknown.length > 0) {
        const names = data.environments.map((each) => each.name).join(', ');

        throw new UsageError(
            `No environment is named "${unknown.join('", "')}". The workspace has: ${names === '' ? 'none' : names}.`,
        );
    }

    return {
        ...data,
        environments: data.environments.filter((each) => isAsked(each, asked)),
    };
}

/**
 * The workspace as a delivery to somebody else wants it: its own title and version, only the
 * environments asked for, and none of the parts left out. Pure: it reads nothing and changes
 * nothing of what it is handed.
 */
export function tailorData(data: WorkspaceData, asked: Tailoring): WorkspaceData {
    const named: WorkspaceData = {
        ...data,
        name: asked.title ?? data.name,
        version: asked.version ?? data.version,
    };
    const only = withEnvs(named, asked.envs);

    return PARTS.filter((part) => asked.without.includes(part)).reduce(
        (tailored, part) => WITHOUT[part](tailored),
        only,
    );
}
