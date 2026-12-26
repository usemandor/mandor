import { MIB_BYTES } from '@mandor/schema';

import { usePreferenceValue } from './usePreferenceValue.js';

/** A limit of the settings kept in mebibytes, read in the bytes a reader compares against. */
export function useLimitBytes(key: 'limits.formatMb' | 'limits.hexMb'): number {
    return Number(usePreferenceValue(key)) * MIB_BYTES;
}
