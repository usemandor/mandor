import { queueStore } from '../queue-store.js';

type QueueStop = {
    onFocus: () => void;
    tabIndex: number;
};

/** What a button of the card carries to be one of the places the arrows walk, one the tab stop. */
export function queueStop(id: string, stop: boolean): QueueStop {
    return {
        onFocus: () => {
            queueStore.getState().setLine(id);
        },
        tabIndex: stop ? 0 : -1,
    };
}
