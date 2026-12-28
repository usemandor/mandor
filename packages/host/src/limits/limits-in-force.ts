import type { LimitsConfigureRequest } from '@mandor/ipc';
import { MIB_BYTES, resolvePreferenceValues } from '@mandor/schema';
import type { PickLimits } from '@mandor/store-fs';

// Main keeps one set per process: the window hands its own over when it is up and at each change,
// and until then the ones Mandor ships hold.
let chosen: LimitsConfigureRequest | null = null;

function shippedLimits(): LimitsConfigureRequest {
    const values = resolvePreferenceValues({});

    return {
        importFileMb: Number(values['limits.importFileMb']),
        importBatchMb: Number(values['limits.importBatchMb']),
        importReadSeconds: Number(values['limits.importReadSeconds']),
        schemaMb: Number(values['limits.schemaMb']),
        searchFileMb: Number(values['limits.searchFileMb']),
        searchResults: Number(values['limits.searchResults']),
        compareMb: Number(values['limits.compareMb']),
    };
}

/** The limits to hold to now: read it when the work is done, never kept from before. */
export function limitsInForce(): LimitsConfigureRequest {
    return chosen ?? shippedLimits();
}

/** Takes what the window chose; `null` goes back to what Mandor ships. */
export function setLimitsInForce(limits: LimitsConfigureRequest | null): void {
    chosen = limits;
}

/** The most an import reads now, in bytes: of one file, and of all that came together. */
export function importSizesInForce(): PickLimits {
    const { importFileMb, importBatchMb } = limitsInForce();

    return { fileBytes: importFileMb * MIB_BYTES, totalBytes: importBatchMb * MIB_BYTES };
}

/** How long one document may take to be read now, in milliseconds. */
export function importReadMsInForce(): number {
    return limitsInForce().importReadSeconds * 1000;
}

/** The most a GraphQL schema may weigh now, in bytes, wherever it comes from. */
export function schemaBytesInForce(): number {
    return limitsInForce().schemaMb * MIB_BYTES;
}
