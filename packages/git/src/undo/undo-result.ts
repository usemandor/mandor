import type { UndoKind } from '../history/undo-trailer.js';

/**
 * Why a change cannot be taken back as asked, without writing over work of today: something
 * else sits where it was, or was edited since, or has its name, or waits for a conflict to be
 * answered.
 */
export type UndoBlockReason =
    'occupied' | 'changed-since' | 'conflict' | 'in-conflict' | 'name-taken' | 'unreadable';

export type UndoBlock = { reason: UndoBlockReason; name: string };

export type UndoResult =
    | { status: 'done'; kind: UndoKind; paths: string[]; left: string[] }
    | { status: 'nothing' }
    | { status: 'blocked'; blocks: UndoBlock[] };
