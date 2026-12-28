import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { ownEmail } from '../../src/history/own-email.js';
import { IDENTITY } from '../../src/repo/ensure-identity.js';
import { origins } from '../support/origin.js';

const origin = origins();

describe('the email this machine signs with (own-email)', () => {
    it('is the one set for the origin, and the one of the app when none is', async () => {
        const { root } = await origin();

        await run(['config', 'user.email', 'ana@example.com'], root);
        await expect(ownEmail(root)).resolves.toBe('ana@example.com');

        await run(['config', '--unset', 'user.email'], root);
        await expect(ownEmail(root)).resolves.toBe(IDENTITY['user.email']);
    });
});
