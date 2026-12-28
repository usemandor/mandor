import { describe, expect, it } from 'vitest';

import { isRunning } from '../../src/disk/is-running.js';

describe('isRunning', () => {
    it('tells a process that runs from one that is gone', () => {
        expect(isRunning(process.pid)).toBe(true);
        expect(isRunning(2 ** 30)).toBe(false);
    });
});
