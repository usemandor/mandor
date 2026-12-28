import type { ChangeListing } from '../hooks/useChangeList.js';

/** Whether the whole history was read and there is nothing in it. */
export function isBareHistory(list: ChangeListing): boolean {
    return list.status === 'ready' && list.rows.length === 0;
}
