/** How many sockets and timers of this process keep it alive. */
export function alive(): string[] {
    return process.getActiveResourcesInfo().filter((name) => /TCPSocket|Timeout/u.test(name));
}

/**
 * What is still alive once the sockets had their say. It counts turns of the loop and not a
 * clock: a timer of the test would be among the ones sought.
 */
export async function left(most: number): Promise<string[]> {
    for (let turn = 0; turn < 100_000 && alive().length > most; turn += 1) {
        await new Promise((resolve) => setImmediate(resolve));
    }

    return alive();
}
