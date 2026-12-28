import { limitsConfigureRequestSchema } from '@mandor/ipc';
import { KIB_BYTES, type ResolvedPreferenceValues } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { setDrawnMarkdownLimit } from '@mandor/ui';
import { useEffect } from 'react';

/**
 * Hands the limits to who holds to them without reading the settings. Main is told what the
 * person chose once the window is up and at every change, and `ui`, which knows no preference,
 * is given how much markdown it draws.
 */
export function useAppliedLimits(values: ResolvedPreferenceValues): void {
    const importFileMb = values['limits.importFileMb'];
    const importBatchMb = values['limits.importBatchMb'];
    const importReadSeconds = values['limits.importReadSeconds'];
    const schemaMb = values['limits.schemaMb'];
    const searchFileMb = values['limits.searchFileMb'];
    const searchResults = values['limits.searchResults'];
    const markdownKb = values['limits.markdownKb'];
    const compareMb = values['limits.compareMb'];

    useEffect(() => {
        setDrawnMarkdownLimit(Number(markdownKb) * KIB_BYTES);
    }, [markdownKb]);

    useEffect(() => {
        const choice = limitsConfigureRequestSchema.safeParse({
            importFileMb: Number(importFileMb),
            importBatchMb: Number(importBatchMb),
            importReadSeconds: Number(importReadSeconds),
            schemaMb: Number(schemaMb),
            searchFileMb: Number(searchFileMb),
            searchResults: Number(searchResults),
            compareMb: Number(compareMb),
        });

        if (choice.success) {
            fireAndForget(bridge.limits.configure(choice.data));
        }
    }, [
        importFileMb,
        importBatchMb,
        importReadSeconds,
        schemaMb,
        searchFileMb,
        searchResults,
        compareMb,
    ]);
}
