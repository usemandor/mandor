/** The last thing asked of the calls of each connection, so the next one goes after it. */
const LAST = new Map<string, Promise<void>>();

/**
 * Runs what was asked of the calls of one connection in the order it was asked: a message never
 * overtakes the start of its call, nor the end of the sending the message before it.
 */
export function inCallTurn(connectionId: string, task: () => Promise<void>): Promise<void> {
    const turn = (LAST.get(connectionId) ?? Promise.resolve()).then(task, task).finally(() => {
        if (LAST.get(connectionId) === turn) {
            LAST.delete(connectionId);
        }
    });

    LAST.set(connectionId, turn);

    return turn;
}
