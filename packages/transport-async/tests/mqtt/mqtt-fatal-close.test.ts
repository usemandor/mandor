import { describe, expect, it } from 'vitest';

import { isFatalMqttClose } from '../../src/mqtt/mqtt-fatal-close.js';

describe('the closes another attempt only repeats', () => {
    it('takes credentials, authorization and a taken over client id as final', () => {
        expect([4, 5, 134, 135, 142].filter(isFatalMqttClose)).toEqual([4, 5, 134, 135, 142]);
        expect([0, 3, 136, 137, 139, 141].filter(isFatalMqttClose)).toEqual([]);
    });
});
