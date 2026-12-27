import type { SavedGraphqlSchemaEntry } from '@mandor/schema';
import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';
import { MenuItem, MenuSeparator } from '@mandor/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { savedSchemasRevision, subscribeSavedSchemas } from '../../lib/saved-schemas-revision.js';

type SavedSchemaItemsProps = {
    /** The schema the request reads, checked in the list; `undefined`: none of these. */
    chosen: string | undefined;
    workspaceId: string;
    onChoose: (schemaId: string) => void;
};

/** None listed yet: the same empty list at every render, so nothing redraws for it. */
const NONE: readonly SavedGraphqlSchemaEntry[] = [];

/**
 * The schemas of the workspace, one line each, asked for when the menu opens: a menu that is
 * never opened reads no folder. With none, the menu goes from the server straight to the import.
 */
export function SavedSchemaItems({ chosen, onChoose, workspaceId }: SavedSchemaItemsProps) {
    const fail = useFailureToast();
    const [entries, setEntries] = useState(NONE);
    const revision = useSyncExternalStore(subscribeSavedSchemas, savedSchemasRevision);

    useEffect(() => {
        let live = true;

        fireAndForget(
            bridge.savedGraphqlSchemas.list({ workspaceId }).then((result) => {
                if (!live) {
                    return;
                }

                if (!result.ok) {
                    fail(result.error.code);

                    return;
                }

                setEntries(result.value);
            }),
        );

        return () => {
            live = false;
        };
    }, [fail, revision, workspaceId]);

    if (entries.length === 0) {
        return null;
    }

    return (
        <>
            <MenuSeparator />
            {entries.map((entry) => (
                <MenuItem
                    checked={entry.id === chosen}
                    key={entry.id}
                    onSelect={() => {
                        onChoose(entry.id);
                    }}
                >
                    {entry.name}
                </MenuItem>
            ))}
        </>
    );
}
