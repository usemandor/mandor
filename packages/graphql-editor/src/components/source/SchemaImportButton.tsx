import { useMessages } from '@mandor/i18n';
import { bridge, useFailureToast } from '@mandor/shell';
import { EmptyAction } from '@mandor/ui';

import { changeSavedSchemas } from '../../lib/change-saved-schemas.js';

type SchemaImportButtonProps = {
    /** The workspace the schema is kept in; a request outside one has nowhere to keep it. */
    workspaceId: string | undefined;
    onChoose: (schemaId: string) => void;
};

/**
 * Imports a schema file into the workspace, and the request reads it as soon as it lands: the way
 * to a schema for a server that does not answer the introspection.
 */
export function SchemaImportButton({ onChoose, workspaceId }: SchemaImportButtonProps) {
    const labels = useMessages('graphql');
    const fail = useFailureToast();

    if (workspaceId === undefined) {
        return null;
    }

    return (
        <EmptyAction
            icon="import"
            onClick={() => {
                changeSavedSchemas(
                    bridge.savedGraphqlSchemas.import({ workspaceId }),
                    fail,
                    (entry) => {
                        if (entry !== null) {
                            onChoose(entry.id);
                        }
                    },
                );
            }}
        >
            {labels('docsImport')}
        </EmptyAction>
    );
}
