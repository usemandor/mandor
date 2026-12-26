import { describe, expect, it } from 'vitest';

import { phraseOfStatus } from '../../../src/openapi/export/status-phrases.js';

describe('what a response says of itself when nobody wrote it', () => {
    it.each([
        ['200', 'OK'],
        ['201', 'Created'],
        ['404', 'Not Found'],
        ['413', 'Payload Too Large'],
        ['422', 'Unprocessable Entity'],
        ['599', 'Server error'],
        ['2XX', 'Success'],
        ['1XX', 'Informational'],
        ['3XX', 'Redirection'],
        ['4XX', 'Client error'],
        ['default', 'Any other response'],
    ])('%s is %s', (key, phrase) => {
        expect(phraseOfStatus(key)).toBe(phrase);
    });
});
