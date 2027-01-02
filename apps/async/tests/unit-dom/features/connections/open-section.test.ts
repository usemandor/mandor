import { describe, expect, it } from 'vitest';

import {
    BESIDE_LABELS,
    shownSectionOf,
} from '../../../../src/renderer/features/connections/lib/open-section.js';

describe('the section of the strip that is open', () => {
    it('is the one asked where the transport has it', () => {
        expect(shownSectionOf('settings', 'mqtt')).toBe('settings');
        expect(shownSectionOf('schema', 'websocket')).toBe('schema');
    });

    it('calls what travels beside a payload by the word of its protocol', () => {
        expect(BESIDE_LABELS).toEqual({ mqtt: 'publishSettings', stomp: 'sectionHeaders' });
    });

    it('falls back to the payload where the transport has no such section', () => {
        expect(shownSectionOf('settings', 'websocket')).toBe('payload');
    });
});
