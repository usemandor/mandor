import { describe, expect, it } from 'vitest';

import {
    TEXT_COMMANDS,
    windowTextCommandRequestSchema,
} from '../../src/window/window-text-command.js';

describe('windowTextCommandRequestSchema', () => {
    it.each(TEXT_COMMANDS)('takes %s', (command) => {
        expect(windowTextCommandRequestSchema.parse({ command })).toEqual({ command });
    });

    it('refuses a command the menu does not have', () => {
        expect(windowTextCommandRequestSchema.safeParse({ command: 'delete' }).success).toBe(false);
    });

    it('refuses a renderer that hands over text to be pasted', () => {
        expect(
            windowTextCommandRequestSchema.safeParse({ command: 'paste', text: 'x' }).success,
        ).toBe(false);
    });
});
