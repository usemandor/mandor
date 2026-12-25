import { afterEach, describe, expect, it } from 'vitest';

import { refusalText } from '../../../src/auth/oauth/refusal-text.js';
import {
    forgetSessionSecrets,
    rememberSessionSecrets,
} from '../../../src/secret/session-secrets.js';

afterEach(() => {
    forgetSessionSecrets();
});

describe('what a server says of a refusal', () => {
    it('leaves a short reason as it came', () => {
        expect(refusalText('HTTP 400: invalid_client')).toBe('HTTP 400: invalid_client');
    });

    it('is cut without leaving half of a character', () => {
        expect(refusalText(`${'x'.repeat(299)}😀 and more`)).toBe('x'.repeat(299));
    });

    it('hides a secret before the cut can leave half of it', () => {
        rememberSessionSecrets(['the-client-secret']);

        expect(refusalText(`${'x'.repeat(295)}the-client-secret`)).not.toContain('the-c');
    });
});
