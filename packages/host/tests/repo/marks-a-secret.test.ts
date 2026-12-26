import { describe, expect, it } from 'vitest';

import { marksASecret } from '../../src/repo/marks-a-secret.js';

describe('a text that marks a variable as secret', () => {
    it.each([
        '    secret: true',
        'secret: True # typed by hand',
        '  - secret: true',
        '- { name: TOKEN, secret: true }',
        '- {name: TOKEN,secret: true}',
        '"secret": true',
        "'secret' : true",
        'secret:',
        'secret: *yes',
        'secret: "false"',
        'secret: falsely',
    ])('is told by %s', (line) => {
        expect(marksASecret(`variables:\n${line}\n  - name: [`)).toBe(true);
    });

    it.each([
        'secret: false',
        'secret:false',
        'secret: False # no',
        '- { secret: false, name: HOST }',
        'secret:\n      false',
        'client_secret: abc',
        'name: secret',
        'secrets: true',
    ])('is not told by %s', (line) => {
        expect(marksASecret(`variables:\n${line}\n`)).toBe(false);
    });
});
