import { describe, expect, it } from 'vitest';

import { shownWill } from '../../../../../src/renderer/features/connections/lib/shown-will.js';

describe('what the fields of the last will show', () => {
    it('is the default of each one while nobody wrote a will', () => {
        expect(shownWill(undefined)).toEqual({
            delaySeconds: 0,
            payload: '',
            qos: '0',
            retain: false,
            topic: '',
        });
    });

    it('is what a file says, and the default of what it leaves out', () => {
        expect(shownWill({ payload: 'gone', qos: 2, topic: 'plant/down' })).toMatchObject({
            delaySeconds: 0,
            payload: 'gone',
            qos: '2',
            retain: false,
        });
    });
});
