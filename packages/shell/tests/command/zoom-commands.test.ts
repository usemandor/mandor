import { windowBridge } from '@mandor/ipc/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZOOM_COMMANDS } from '../../src/command/zoom-commands.js';
import { DEFAULT_SHORTCUTS, shellStore } from '../../src/index.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the commands of the zoom of the window', () => {
    it('ask main for one step each, in, out and back', () => {
        const zoom = vi.spyOn(windowBridge().window, 'zoom');

        for (const command of ZOOM_COMMANDS) {
            command.run(shellStore.getState());
        }

        expect(zoom.mock.calls).toEqual([[{ step: 'in' }], [{ step: 'out' }], [{ step: 'reset' }]]);
    });

    /** Main hears these keys before the page; the table only says which they are. */
    it('have their keys written down beside the rest', () => {
        const zoom = DEFAULT_SHORTCUTS.filter((each) => each.command.startsWith('window.'));

        expect(zoom.map((each) => each.combination)).toEqual([
            '$mod+Equal',
            '$mod+Minus',
            '$mod+Digit0',
        ]);
    });
});
