import { createTurns, type Turns } from './turns.js';

/** What a window asks of its gRPC calls, kept in the order it was asked. */
export type CallTurns = Turns & {
    /** The calls asked for that the port has not been handed yet: a cancel takes them out. */
    starting: Set<string>;
};

/**
 * The turns of the calls, by the id of each: a message asked right after the start of its call
 * would find no call, and two messages could leave the other way round.
 */
export function createCallTurns(): CallTurns {
    return { ...createTurns(), starting: new Set() };
}
