import { limitsConfigureRequestSchema } from '@mandor/ipc';
import type { ResolvedPreferenceValues } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect } from 'react';

/**
 * Main holds to limits it cannot read, since the settings live in this window: it is told what
 * the person chose once the window is up and at every change.
 */
export function useAppliedLimits(values: ResolvedPreferenceValues): void {
    const importFileMb = values['limits.importFileMb'];
    const importBatchMb = values['limits.importBatchMb'];
    const importReadSeconds = values['limits.importReadSeconds'];
    const schemaMb = values['limits.schemaMb'];
    const searchFileMb = values['limits.searchFileMb'];
    const searchResults = values['limits.searchResults'];

    useEffect(() => {
        const choice = limitsConfigureRequestSchema.safeParse({
            importFileMb: Number(importFileMb),
            importBatchMb: Number(importBatchMb),
            importReadSeconds: Number(importReadSeconds),
            schemaMb: Number(schemaMb),
            searchFileMb: Number(searchFileMb),
            searchResults: Number(searchResults),
        });

        if (choice.success) {
            fireAndForget(bridge.limits.configure(choice.data));
        }
    }, [importFileMb, importBatchMb, importReadSeconds, schemaMb, searchFileMb, searchResults]);
}
