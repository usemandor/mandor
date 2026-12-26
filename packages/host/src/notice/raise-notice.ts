import { CHANNELS, type NoticeCode, type NoticeParam, type NoticePush } from '@mandor/ipc';

import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';

/** More than this and the oldest are forgotten: a window that never listens must not grow main. */
const KEPT = 50;

/**
 * What a module of main raises to tell the person something nobody asked for. The window
 * translates the code, so main never holds a sentence; `key` folds repeats of one cause into a
 * single toast.
 */
export type NoticeOutbox = {
    raise: (
        code: NoticeCode,
        tone: NoticePush['tone'],
        params?: Record<string, NoticeParam>,
        key?: string,
    ) => void;
    /** The window told this one: it is not kept for a window that loads again. */
    heard: (id: number) => void;
    /** What was raised and nobody heard yet, oldest first, for a window that listened late. */
    list: () => NoticePush[];
};

/**
 * The outbox of one window: it pushes each notice as it is raised and keeps the ones nobody
 * heard, so those born before the window mounted its listener are still told. One per
 * window, because the ids count what that window has been sent.
 */
export function createNoticeOutbox(target: PushTarget): NoticeOutbox {
    const kept: NoticePush[] = [];
    let counter = 0;

    return {
        raise: (code, tone, params, key) => {
            counter += 1;

            const notice: NoticePush = {
                id: counter,
                code,
                tone,
                ...(params === undefined ? {} : { params }),
                ...(key === undefined ? {} : { key }),
            };

            kept.push(notice);

            if (kept.length > KEPT) {
                kept.shift();
            }

            pushToWindow(target, CHANNELS.noticeRaised, notice);
        },
        heard: (id) => {
            const at = kept.findIndex((notice) => notice.id === id);

            if (at !== -1) {
                kept.splice(at, 1);
            }
        },
        list: () => [...kept],
    };
}
