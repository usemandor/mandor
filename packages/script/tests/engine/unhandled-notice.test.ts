import { describe, expect, it } from 'vitest';

import { unhandledNotice } from '../../src/engine/unhandled-notice.js';

/** A script of three lines whose first is the fourth of what runs. */
const SPAN = { offset: 3, lines: 3 };

describe('unhandledNotice', () => {
    it('names the script and the line of the frame inside it', () => {
        const stack = '    at <anonymous> (script.js:5:11)\n';

        expect(unhandledNotice({ message: 'Error: x', stack }, SPAN, 'Orders')).toEqual({
            level: 'error',
            notice: 'unhandled-rejection',
            params: { name: 'Orders', line: 2, message: 'Error: x' },
        });
    });

    it('leaves the line out when no frame is of the script', () => {
        expect(unhandledNotice({ message: 'x', stack: '' }, SPAN, 'Orders')).toEqual({
            level: 'error',
            notice: 'unhandled-rejection-unplaced',
            params: { name: 'Orders', message: 'x' },
        });
    });
});
