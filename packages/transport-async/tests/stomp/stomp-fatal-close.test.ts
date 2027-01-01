import { describe, expect, it } from 'vitest';

import { isFatalStompClose, STOMP_CREDENTIALS_CLOSE } from '../../src/stomp/stomp-fatal-close.js';
import { isStompVersion, STOMP_VERSIONS } from '../../src/stomp/stomp-version.js';

describe('the close of refused credentials', () => {
    it('is the only one not worth asking again', () => {
        expect(isFatalStompClose(STOMP_CREDENTIALS_CLOSE)).toBe(true);
        expect([1000, 1006, 4400].filter(isFatalStompClose)).toEqual([]);
    });

    it('knows the versions it speaks', () => {
        expect(STOMP_VERSIONS.every(isStompVersion)).toBe(true);
        expect(isStompVersion('2.0')).toBe(false);
    });
});
