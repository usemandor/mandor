import { failure } from '@mandor/ipc';
import { bridge, fireAndForget, useRepoChanged } from '@mandor/shell';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import type { GraphqlSchemaAsk, GraphqlSchemaFacts } from '../lib/graphql-schema-view.js';
import {
    bumpSavedSchemas,
    savedSchemasRevision,
    subscribeSavedSchemas,
} from '../lib/saved-schemas-revision.js';

type SavedFacts = GraphqlSchemaFacts & { source: 'saved' };

/** What a read came to, under the schema and the revision it was asked for. */
type SavedRead = { facts: SavedFacts; key: string };

/**
 * How many reads the window made. Each read is a version of its own: the file may have changed
 * on disk between two, and a schema built from the old text must not be handed out for the new.
 */
let reads = 0;

/** A read in flight: no schema yet, and no failure either. */
function pendingFacts(key: string): SavedFacts {
    return { error: null, loading: true, saved: null, source: 'saved', version: `saved:${key}` };
}

/** What reading the schema of the workspace says: its name and its text, or why it has none. */
async function readSaved(workspaceId: string, id: string, key: string): Promise<SavedFacts> {
    const result = await bridge.savedGraphqlSchemas
        .read({ id, workspaceId })
        .catch(() => failure('unknown', 'The schema of the workspace could not be read'));
    const version = `saved:${key}#${String(++reads)}`;

    if (!result.ok) {
        return { error: result.error.code, loading: false, saved: null, source: 'saved', version };
    }

    const { name, sdl } = result.value;

    return { error: null, loading: false, saved: { name, sdl }, source: 'saved', version };
}

/**
 * The schema of the workspace a request reads instead of asking its server, read when it is
 * first looked at and again whenever the schemas change, in the window or under it. Without an
 * id it reads nothing: the request asks its server. One that is gone says so with its own code.
 */
export function useSavedGraphqlSchema(
    workspaceId: string | undefined,
    schemaId: string | undefined,
): GraphqlSchemaAsk {
    const revision = useSyncExternalStore(subscribeSavedSchemas, savedSchemasRevision);
    const [read, setRead] = useState<SavedRead | null>(null);
    const key = JSON.stringify([workspaceId, schemaId, revision]);
    const pending = useMemo(() => pendingFacts(key), [key]);
    const facts = read?.key === key ? read.facts : pending;

    useRepoChanged(
        (entity) => entity.area === 'graphql-schema' && entity.workspaceId === workspaceId,
        bumpSavedSchemas,
    );

    useEffect(() => {
        let live = true;

        if (workspaceId === undefined || schemaId === undefined) {
            return;
        }

        fireAndForget(
            readSaved(workspaceId, schemaId, key).then((next) => {
                if (live) {
                    setRead({ facts: next, key });
                }
            }),
        );

        return () => {
            live = false;
        };
    }, [key, schemaId, workspaceId]);

    return { facts, refresh: bumpSavedSchemas };
}
