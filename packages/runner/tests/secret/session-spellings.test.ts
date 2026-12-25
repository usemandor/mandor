import { answerSpellings, spellingsToHide } from '@mandor/vars';
import type * as Vars from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { redactAnswer, redactMessage } from '../../src/secret/redact-message.js';
import { forgetSessionSecrets, rememberSessionSecrets } from '../../src/secret/session-secrets.js';
import { sessionHidingSpellings } from '../../src/secret/session-spellings.js';

vi.mock('@mandor/vars', async (load) => {
    const vars = await load<typeof Vars>();

    return {
        ...vars,
        answerSpellings: vi.fn(vars.answerSpellings),
        spellingsToHide: vi.fn(vars.spellingsToHide),
    };
});

const FIRST = 'first-secret-value';
const SECOND = 'second secret value';

/** Every value handed to be spelled, in the order it was. */
function spelled(spell: typeof spellingsToHide): string[] {
    return vi.mocked(spell).mock.calls.flatMap(([values]) => values);
}

beforeEach(() => {
    vi.clearAllMocks();
});

afterEach(() => {
    forgetSessionSecrets();
});

describe('the spellings the secrets of a session are hidden by', () => {
    it('are worked out once per value, however many messages go out', () => {
        rememberSessionSecrets([FIRST, SECOND]);
        redactMessage({ text: 'a' });
        redactMessage({ text: 'b' });
        redactAnswer({ text: 'c' });
        redactAnswer({ text: 'd' });

        expect(spelled(spellingsToHide)).toEqual([FIRST, SECOND]);
        expect(spelled(answerSpellings)).toEqual([FIRST, SECOND]);
    });

    it('take in a value met after they were worked out, and spell only that one', () => {
        rememberSessionSecrets([FIRST]);
        redactMessage({ text: 'a' });
        redactAnswer({ text: 'a' });
        rememberSessionSecrets([SECOND]);

        expect(redactMessage({ text: `x ${SECOND} y` })).toEqual({ text: 'x [redacted] y' });
        expect(redactAnswer({ text: btoa(SECOND) })).toEqual({ text: '[redacted]' });
        expect(spelled(spellingsToHide)).toEqual([FIRST, SECOND]);
        expect(spelled(answerSpellings)).toEqual([FIRST, SECOND]);
    });

    it('hide whole a value that starts with one met before', () => {
        rememberSessionSecrets([FIRST, `${FIRST}-and-more`]);

        expect(redactMessage({ text: `x ${FIRST}-and-more y` })).toEqual({
            text: 'x [redacted] y',
        });
    });

    it('go with the list when the session forgets it', () => {
        rememberSessionSecrets([FIRST]);
        redactMessage({ text: FIRST });
        redactAnswer({ text: FIRST });
        forgetSessionSecrets();

        expect(sessionHidingSpellings()).toEqual([]);
        expect(redactMessage({ text: FIRST })).toEqual({ text: FIRST });
        expect(redactAnswer({ text: FIRST })).toEqual({ text: FIRST });
    });
});
