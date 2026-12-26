import type { DraftState } from '@mandor/validate';
import { useMemo } from 'react';

import { useSchemaChecker } from './useSchemaChecker.js';
import { useSettledValue } from './useSettledValue.js';

/**
 * What a text offers the action that reads it, as `read` judges it: read once the typing pauses,
 * since parsing megabytes at every key lags it, and again when the schema checker arrives, which
 * is when a schema read before it gets its verdict. `owner` is the document: another one is read
 * at once.
 */
export function useDraftState(
    read: (text: string) => DraftState,
    text: string,
    owner: string,
): DraftState {
    const checked = useSchemaChecker();
    const settled = useSettledValue(text, owner);
    const judged = useMemo(() => ({ checked, state: read(settled) }), [checked, read, settled]);

    return judged.state;
}
