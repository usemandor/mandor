import type { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { onSystemResume } from '../../../../src/main/ws/system-resume.js';

const power = vi.hoisted(() => ({ monitor: undefined as EventEmitter | undefined }));

vi.mock('electron', async () => {
    const events = await import('node:events');
    const monitor = new events.EventEmitter();

    power.monitor = monitor;

    return { powerMonitor: monitor };
});

describe('onSystemResume', () => {
    it('tells of each wake of the machine until it is undone', () => {
        const listener = vi.fn();
        const stop = onSystemResume(listener);

        power.monitor?.emit('resume');
        stop();
        power.monitor?.emit('resume');

        expect(listener).toHaveBeenCalledOnce();
    });
});
