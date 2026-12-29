import type { SharedNotice } from '../models.slice.js';
import { modelsStore } from '../models-store.js';

/** Has the window say what a change made from a request did with a shared response. */
export function noteShared(notice: SharedNotice): void {
    modelsStore.getState().setNotice(notice);
}
