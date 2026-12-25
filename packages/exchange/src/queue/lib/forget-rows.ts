import type { ImportRow } from '@mandor/ipc';
import { bridge } from '@mandor/shell';

import { importRowsStore } from '../../import/import-rows-store.js';

/** Takes out of the list the rows that stand in one of these states. */
export async function forgetRows(states: ReadonlySet<ImportRow['state']>): Promise<void> {
    const { byId, ids } = importRowsStore.getState();
    const gone = ids.filter((id) => {
        const row = byId[id];

        return row !== undefined && states.has(row.state);
    });

    if (gone.length > 0) {
        await bridge.import.forget({ ids: gone });
    }
}
