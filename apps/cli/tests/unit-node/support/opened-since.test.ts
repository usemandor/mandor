// What the fixture of the connection tests tells when one of them leaves something running.
import { describe, expect, it } from 'vitest';

import { openedSince } from './opened-since.js';

const FAR_MS = 60_000;

describe('what a stretch of a test left open', () => {
    it('names a timer still running, with the file that started it', () => {
        const opened = openedSince();
        const timer = setInterval(String, FAR_MS);

        expect(opened.left()).toMatch(/^Timeout\n[^]*opened-since\.test\.ts/u);

        clearInterval(timer);
        opened.stop();
    });

    it('names none that keeps nothing running, nor one started before', () => {
        const before = setInterval(String, FAR_MS);
        const opened = openedSince();
        const loose = setInterval(String, FAR_MS).unref();

        expect(opened.left()).toBe('');

        clearInterval(before);
        clearInterval(loose);
        opened.stop();
    });

    it('forgets a timer once it is cleared', async () => {
        const opened = openedSince();

        clearInterval(setInterval(String, FAR_MS));
        // The runtime tells what it closed at the end of the turn.
        await new Promise((resolve) => {
            setImmediate(resolve);
        });

        expect(opened.left()).toBe('');

        opened.stop();
    });
});
