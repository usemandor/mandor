import { describe, expect, it } from 'vitest';

import { PREFERENCE_DEFINITIONS } from '@mandor/schema';

import { scriptsConfigureRequestSchema } from '../../src/script/scripts-configure.js';

function largestOf(key: string): number {
    const definition = PREFERENCE_DEFINITIONS.find((candidate) => candidate.key === key);
    const values = definition !== undefined && 'values' in definition ? definition.values : [];

    return Math.max(...values.map(Number));
}

describe('scriptsConfigureRequestSchema', () => {
    const chosen = { maxSeconds: 30, maxBodyMb: 10 };

    it('takes what the settings offer, up to their largest', () => {
        const largest = {
            maxSeconds: largestOf('scripts.maxSeconds'),
            maxBodyMb: largestOf('scripts.maxBodyMb'),
        };

        expect(scriptsConfigureRequestSchema.safeParse(chosen).success).toBe(true);
        expect(scriptsConfigureRequestSchema.safeParse(largest).success).toBe(true);
    });

    it.each([
        ['more seconds than offered', { ...chosen, maxSeconds: 61 }],
        ['a bigger body than offered', { ...chosen, maxBodyMb: 26 }],
        ['no time at all', { ...chosen, maxSeconds: 0 }],
        ['a negative size', { ...chosen, maxBodyMb: -1 }],
        ['a part of a second', { ...chosen, maxSeconds: 1.5 }],
        ['text', { ...chosen, maxBodyMb: '10' }],
        ['a limit of its own', { ...chosen, memoryBytes: 1 }],
        ['half of it', { maxSeconds: 5 }],
    ])('refuses %s', (_what, request) => {
        expect(scriptsConfigureRequestSchema.safeParse(request).success).toBe(false);
    });
});
