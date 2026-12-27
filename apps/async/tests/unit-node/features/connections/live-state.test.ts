import { describe, expect, it } from 'vitest';

import {
    carriesSends,
    isLive,
} from '../../../../src/renderer/features/connections/lib/live-state.js';

describe('isLive', () => {
    it('counts an open socket, one still dialling and one waiting to dial again as live', () => {
        expect(isLive('open')).toBe(true);
        expect(isLive('connecting')).toBe(true);
        expect(isLive('reconnecting')).toBe(true);
    });

    it('counts the quiet faces as not live', () => {
        expect(isLive('idle')).toBe(false);
        expect(isLive('closing')).toBe(false);
        expect(isLive('closed')).toBe(false);
        expect(isLive('error')).toBe(false);
    });
});

describe('carriesSends', () => {
    it('leaves out the socket that only waits to dial again', () => {
        expect(carriesSends('open')).toBe(true);
        expect(carriesSends('connecting')).toBe(true);
        expect(carriesSends('reconnecting')).toBe(false);
    });
});
