import type { HistoryDraft } from '@mandor/ipc';
import { createContext } from 'react';

/**
 * Who opens a send as a request. The history cannot: requests belong to another feature, so the
 * app hands the way in to the tab.
 */
export const OpenDraftContext = createContext<(draft: HistoryDraft) => void>(() => undefined);
