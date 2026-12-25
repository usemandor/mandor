import { type ByConnection, withComposer, withComposerSaved } from './by-connection.js';

/** The part of a composer store the actions need: the composers it holds, by connection. */
type Held<T> = { byConnection: ByConnection<T> };

type SetHeld<T> = (update: (state: Held<T>) => Held<T>) => void;

/**
 * What every composer store does the same way, whatever it composes: hold one composer per
 * connection, drop it, put back a draft, and say it matches its file again. What a store does
 * with what it holds (the typing, the file it came from) stays with that store.
 */
export function composerActions<T extends { dirty: boolean }>(set: SetHeld<T>) {
    return {
        byConnection: {} as ByConnection<T>,
        clear: (connectionId: string): void => {
            set((state) => ({
                byConnection: withComposer(state.byConnection, connectionId, undefined),
            }));
        },
        /** Says a save ended: `written` is the composer as the save read it. */
        markSaved: (connectionId: string, written: T): void => {
            set((state) => ({
                byConnection: withComposerSaved(state.byConnection, connectionId, written),
            }));
        },
        reset: (): void => {
            set(() => ({ byConnection: {} }));
        },
        /** Puts back the draft a composer was closed with, dirty flag included. */
        restore: (connectionId: string, composer: T): void => {
            set((state) => ({
                byConnection: withComposer(state.byConnection, connectionId, composer),
            }));
        },
    };
}
