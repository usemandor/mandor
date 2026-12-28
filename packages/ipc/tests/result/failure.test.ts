import { describe, expect, it } from 'vitest';

import { failure } from '../../src/index.js';

describe('failure', () => {
    it('builds an Err that carries the code for the UI and the message for the log', () => {
        expect(failure('git-missing', 'no git on PATH')).toEqual({
            ok: false,
            error: { code: 'git-missing', message: 'no git on PATH' },
        });
    });

    it('carries an answer only when there is one', () => {
        expect(failure('ws-open-rejected', 'closed', 'HTTP 401').error.answer).toBe('HTTP 401');
        expect(failure('ws-open-rejected', 'closed', undefined).error).not.toHaveProperty('answer');
    });
});
