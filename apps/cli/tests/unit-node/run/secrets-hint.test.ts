import { describe, expect, it } from 'vitest';

import { secretSentences } from '../../../src/run/secrets-hint.js';

describe('what is said of the secrets that stayed', () => {
    it('says one sentence for each cause that happened, with its names and no other', () => {
        const told = secretSentences(
            [{ token: 'no-value', key: 'written-by-script' }, { pass: 'no-value' }, undefined],
            'terminal',
        );

        expect(told).toEqual([
            '`token`, `pass` have no value here: set MANDOR_VAR_TOKEN, MANDOR_VAR_PASS.',
            'Held back `key`: a script wrote the text that holds it. Write {{key}} in the request itself.',
        ]);
    });

    it('gives an agent its way out, and what its server was not started with', () => {
        const causes = [{ 'api-key': 'no-value' as const }];

        expect(secretSentences(causes, 'agent')).toEqual([
            '`api-key` has no value here: set MANDOR_VAR_API_KEY.',
        ]);
        expect(secretSentences(causes, 'agent-without-env')).toEqual([
            '`api-key` has no value here: set MANDOR_VAR_API_KEY and start the server with --allow-secrets-env.',
        ]);
    });

    it('says when the process variable is not read, because nothing declares the name', () => {
        expect(secretSentences([{ token: 'undeclared' }], 'terminal')).toEqual([
            '`token` has no value here: no environment or global in use declares it, so MANDOR_VAR_TOKEN is not read. To use one that does, pass --env.',
        ]);
    });

    it.each([
        ['moved-by-script', 'a script moved the address'],
        ['moved-by-variables', '`variables` moved the address'],
        ['unnamed-address', 'no environment names this address'],
        ['call-url', 'the address came in the curl'],
        ['named-in-variables', 'a value in `variables` names it'],
        ['polling', 'websocket-only'],
    ] as const)('says %s by what happened', (cause, words) => {
        expect(secretSentences([{ token: cause }], 'agent')).toEqual([
            expect.stringContaining(words),
        ]);
    });

    it('says nothing when nothing stayed', () => {
        expect(secretSentences([undefined, {}], 'terminal')).toEqual([]);
    });
});
