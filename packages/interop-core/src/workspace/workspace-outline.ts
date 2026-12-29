import type { Environment } from '@mandor/schema';
import { z } from 'zod';

import { withAuthOnce } from './auth-once.js';
import { collectionNode, type OutlineRules } from './collection-outline.js';
import { docNodes } from './doc-outline.js';
import { connectionId, environmentId, SETTINGS_ID } from './outline-ids.js';
import { barredFor, nodeOf, type OutlineNode } from './outline-node.js';
import {
    connectionKindOf,
    OUTLINE_KINDS,
    OUTLINE_LOSSES,
    type OutlineLoss,
    type UnwrittenKinds,
} from './outline-kind.js';
import { requestsOfWorkspace } from './requests-of-workspace.js';
import { environmentServerNoteOf } from './server-notes.js';
import { environmentSaysAddressOf } from './servers-of-head.js';
import { connectionNoteOf } from './unkept-connection.js';
import { leftOutRoutes, unnamedRoutes } from './unkept-routes.js';
import {
    hasSettings,
    settingsNoteOf,
    unkeptIn,
    unwrittenIn,
    variablesNoteOf,
    type UnkeptLevels,
} from './unkept-parts.js';
import { withTakenResponses } from './with-taken-responses.js';
import type { WorkspaceData } from './workspace-data.js';

export const outlineNodeSchema: z.ZodType<OutlineNode> = z.lazy(() =>
    z
        .object({
            children: z.array(outlineNodeSchema),
            direction: z.literal('incoming').optional(),
            id: z.string().min(1),
            kind: z.enum(OUTLINE_KINDS),
            label: z.string(),
            mark: z.string().optional(),
            reason: z.enum(OUTLINE_LOSSES).or(z.literal('')).optional(),
            unkept: z.array(z.enum(OUTLINE_LOSSES)).optional(),
        })
        .strict(),
);

/**
 * The settings of the workspace, when it has any: its auth, the globals of its origin, and the
 * name a format cannot keep. The label is the window's to say, because main knows no words; the
 * node only says what it stands for.
 */
function settingsNodes(data: WorkspaceData, rules: OutlineRules): OutlineNode[] {
    if (!hasSettings(data, rules.unkept)) {
        return [];
    }

    return [
        nodeOf(
            {
                id: SETTINGS_ID,
                kind: 'settings',
                label: '',
                ...settingsNoteOf(data, rules.unkept),
            },
            [],
            rules.unwritten,
        ),
    ];
}

/**
 * What a workspace holds, as the tree the export offers: its settings, its connections, its
 * environments, its collections with their folders and items, and its notes. `unwritten` is what
 * the format has no place for, and `unkept` what it loses of each level.
 */
export function workspaceOutline(
    data: WorkspaceData,
    unwritten: UnwrittenKinds,
    unkept: UnkeptLevels = { collection: {}, folder: {} },
): OutlineNode[] {
    const here = unwrittenIn(data, unwritten, unkept);

    const written = unkept.responsesOnRequests === true ? withTakenResponses(data) : data;

    return workspaceNodes(written, here, unkeptIn(data, withAuthOnce(data, unkept)));
}

/** An environment: what the format loses of its variables, and what becomes of one it writes as a server. */
function environmentNode(
    environment: Environment,
    unwritten: UnwrittenKinds,
    unkept: UnkeptLevels,
    says: boolean,
): OutlineNode {
    const server = environmentServerNoteOf(unkept.asServer, says);
    const losses = [
        ...server.unkept,
        ...(variablesNoteOf(environment.variables, unkept).unkept ?? []),
    ];
    const node = nodeOf(
        {
            id: environmentId(environment),
            kind: 'environment',
            label: environment.name,
            ...(losses.length === 0 ? {} : { unkept: losses }),
        },
        [],
        unwritten,
    );

    return barredFor(node, server.reason);
}

const NOTHING: ReadonlyMap<string, OutlineLoss> = new Map();

function workspaceNodes(
    data: WorkspaceData,
    unwritten: UnwrittenKinds,
    unkept: UnkeptLevels,
): OutlineNode[] {
    const saysAddress = environmentSaysAddressOf(data, requestsOfWorkspace(data));
    const left = leftOutRoutes(unkept.request?.routes, data.collections);
    const unnamed = unnamedRoutes(unkept.request?.routes, data.collections, left);
    const models = new Map((data.models ?? []).map(({ name, schema }) => [name, schema]));

    return [
        ...settingsNodes(data, { unwritten, unkept, left: NOTHING, unnamed: NOTHING, models }),
        ...data.connections.map((connection) =>
            nodeOf(
                {
                    id: connectionId(connection),
                    kind: connectionKindOf(connection.transport),
                    label: connection.name,
                    ...connectionNoteOf(data, connection, unkept),
                },
                [],
                unwritten,
            ),
        ),
        ...data.environments.map((environment) =>
            environmentNode(environment, unwritten, unkept, saysAddress(environment)),
        ),
        ...data.collections.map((collection, index) =>
            collectionNode(collection, index, { unwritten, unkept, left, unnamed, models }),
        ),
        ...docNodes(data.docs, { unwritten, loss: unkept.docs }),
    ];
}
