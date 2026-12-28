import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

/** The parts of a tab somebody can ask to be taken to. */
export type ArrivalPart =
    | 'fields'
    | 'headers'
    | 'path'
    | 'query'
    | 'response-headers'
    | 'response-schema'
    | 'schema'
    | 'script';

/** A place somebody asked to be taken to, which whoever paints that part picks up once. */
export type Arrival = {
    /** Who owns the part: a tab, an example, a message. */
    resource: string;
    part: ArrivalPart;
    /** The name the place writes: the model it calls. */
    name: string;
    /** The row of a table, by its key, or the moment of a script. */
    row?: string | undefined;
    /** The field of a schema whose reference is meant. */
    after?: string | undefined;
};

/** Held with another key, or before one: no act of the person yet. */
const HELD = new Set(['Alt', 'Control', 'Meta', 'Shift']);

// store-scope: window — a place asked for lasts until the person acts again, origin or not.
export const arrivalStore = createStore<{ asked: Arrival | null }>(() => ({ asked: null }));

function giveUp(event: Event): void {
    if (event instanceof KeyboardEvent && HELD.has(event.key)) {
        return;
    }

    forgetArrival();
}

/** Drops what was asked for: nothing moves a caret after the person has gone on to something. */
export function forgetArrival(): void {
    window.removeEventListener('pointerdown', giveUp, true);
    window.removeEventListener('keydown', giveUp, true);
    arrivalStore.setState({ asked: null });
}

/**
 * Asks to be taken to a place, in place of any asked before. It is never saved: it waits for
 * the part to be painted, which may take a read or a load, and no longer than the next thing
 * the person does.
 */
export function askArrival(arrival: Arrival): void {
    forgetArrival();
    arrivalStore.setState({ asked: arrival });
    window.addEventListener('pointerdown', giveUp, true);
    window.addEventListener('keydown', giveUp, true);
}

/** Says the person was taken there, so coming back to the tab moves nothing. */
export function takeArrival(arrival: Arrival): void {
    if (arrivalStore.getState().asked === arrival) {
        forgetArrival();
    }
}

/** The place asked for in this part of this resource, and `null` when nobody asked. */
export function useArrival(resource: string | undefined, part: ArrivalPart): Arrival | null {
    return useStore(arrivalStore, ({ asked }) =>
        asked?.resource === resource && asked?.part === part ? asked : null,
    );
}
