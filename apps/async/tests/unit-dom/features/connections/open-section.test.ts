import { describe, expect, it } from 'vitest';

import { openSectionOf } from '../../../../src/renderer/features/connections/lib/open-section.js';

describe('the section of the strip that is open', () => {
    it('is the one asked where the transport has it', () => {
        expect(openSectionOf('settings', 'mqtt')).toBe('settings');
        expect(openSectionOf('schema', 'websocket')).toBe('schema');
    });

    it('falls back to the payload where the transport has no such section', () => {
        expect(openSectionOf('settings', 'websocket')).toBe('payload');
    });
});
