import { bridge, createLandedRead } from '@mandor/shell';

import { modelsStore } from '../models-store.js';

const readLanded = createLandedRead();

type Read = Awaited<ReturnType<typeof bridge.model.schemas>>;

/** Reads the schema of every model of a workspace, by name, and keeps them. */
export async function loadModelSchemas(workspaceId: string): Promise<void> {
    modelsStore.getState().wantSchemas(workspaceId);

    await readLanded(
        workspaceId,
        () => bridge.model.schemas({ workspaceId }),
        (result: Read) => {
            if (result.ok) {
                const entries = result.value.map(({ name, schema }): [string, string] => [
                    name,
                    schema,
                ]);

                modelsStore.getState().landSchemas(workspaceId, Object.fromEntries(entries));

                return;
            }

            modelsStore.getState().failSchemas(workspaceId);
        },
    );
}
