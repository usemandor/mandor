import { success } from '@mandor/ipc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '../../src/bridge.js';
import { runTextCommand } from '../../src/text-menu/run-text-command.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('running a command of the text menu', () => {
    it('asks main, and selects all itself only where told how', () => {
        const asked = vi.spyOn(bridge.window, 'textCommand').mockResolvedValue(success({}));
        const selectAll = vi.fn();

        runTextCommand('selectAll', selectAll);
        runTextCommand('copy', selectAll);
        runTextCommand('selectAll', undefined);

        expect(selectAll).toHaveBeenCalledOnce();
        expect(asked.mock.calls).toEqual([[{ command: 'copy' }], [{ command: 'selectAll' }]]);
    });
});
