import { describe, expect, it } from 'vitest';

import { markedSecretNames } from '../../src/environment/marked-secret-names.js';

describe('the names marked secret', () => {
    it('holds a name that is off or has no value, and no name without the mark', () => {
        expect(
            markedSecretNames([
                { name: 'token', value: 'tok', enabled: true, secret: true },
                { name: 'old', value: '', enabled: false, secret: true },
                { name: 'host', value: 'x.test', enabled: true, secret: false },
            ]),
        ).toEqual(['token', 'old']);
    });
});
