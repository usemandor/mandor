/* global window */
/**
 * What a burst of writes from another process costs an app that is open: how long the window
 * stops answering, how soon the writes are on screen and how much processor main spends.
 */

/** The processor time of an idle main over a second. */
const IDLE = 100;

/** Keeps the longest the window has been unable to answer from now on. */
function watchStalls(page) {
    return page.evaluate(() => {
        window.stall = 0;
        window.stalls?.disconnect();
        window.stalls = new PerformanceObserver((list) => {
            const durations = list.getEntries().map(({ duration }) => duration);

            window.stall = Math.max(window.stall, ...durations);
        });
        window.stalls.observe({ entryTypes: ['longtask'] });
    });
}

/** The processor time main has spent since it started, in milliseconds. */
function mainCpu(app) {
    return app.evaluate(() => {
        const { system, user } = process.cpuUsage();

        return (user + system) / 1_000;
    });
}

/** The processor time main spends over the next second, in milliseconds. */
function busyFor(app) {
    return app.evaluate(async () => {
        const before = process.cpuUsage();

        // timing-policy: a load is a share of a span of time, whatever main does in it.
        await new Promise((resolve) => {
            setTimeout(resolve, 1_000);
        });

        const { system, user } = process.cpuUsage(before);

        return (user + system) / 1_000;
    });
}

/** Waits until main has nothing left to do, so a burst is measured from rest. */
async function atRest(app) {
    while ((await busyFor(app)) > IDLE) {
        // Still reading or committing what came before.
    }
}

/**
 * Writes `count` times, one after another, and answers what it cost. `first` and `all` wait for
 * the screen to show the first write and every one of them.
 */
export async function measureBurst({ app, page, count, write, first, all }) {
    await atRest(app);
    await watchStalls(page);

    const cpu = await mainCpu(app);
    const started = Date.now();
    const seenFirst = first().then(() => Date.now() - started);

    for (let at = 1; at <= count; at += 1) {
        await write(at);
    }

    const written = Date.now();

    await all();

    const shown = Date.now();

    return {
        writing: written - started,
        first: await seenFirst,
        after: shown - written,
        stall: Math.round(await page.evaluate(() => window.stall)),
        cpu: Math.round((await mainCpu(app)) - cpu),
    };
}

export function burstLine(label, count, { writing, first, after, stall, cpu }) {
    return (
        `burst ${label}: ${String(count)} writes in ${String(writing)} ms, first on screen ` +
        `at ${String(first)} ms, all ${String(after)} ms after the last, longest stall ` +
        `${String(stall)} ms, main cpu ${String(cpu)} ms\n`
    );
}
