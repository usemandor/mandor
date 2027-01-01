import type { SyncResponse } from '@mandor/transport-sync';

/** What of an answer had arrived when a call was cut, and the type its body reads as. */
export type CutAnswer = { response: SyncResponse; answerType: string };
