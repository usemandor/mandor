import type { ErrorCode } from '@mandor/ipc';
import { createStore } from 'zustand/vanilla';

/** Why the last origin asked for did not open, until the window has said it. */
// store-scope: window — it is said after the switch that raised it dropped every origin store.
export const originFailureStore = createStore<{ code: ErrorCode | null }>(() => ({ code: null }));
