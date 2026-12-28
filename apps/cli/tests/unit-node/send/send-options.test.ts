import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { sendOptions } from '../../../src/send/send-options.js';

describe('the arguments of mandor send', () => {
    it('takes the options of Mandor up to the first word that is not one', () => {
        const options = sendOptions([
            '--json',
            '--workspace=Shop',
            '--env',
            'Local',
            '--var',
            'a=1',
            '--var=b=2',
            'curl',
            '--json',
            '{}',
            'https://api.example.com',
        ]);

        expect(options).toMatchObject({
            json: true,
            workspace: 'Shop',
            env: 'Local',
            vars: ['a=1', 'b=2'],
            command: ['curl', '--json', '{}', 'https://api.example.com'],
        });
    });

    it('gives curl what follows its own first option, or a --', () => {
        expect(sendOptions(['-X', 'POST', 'https://a.example.com']).command).toEqual([
            '-X',
            'POST',
            'https://a.example.com',
        ]);
        expect(sendOptions(['--json', '--', '--json', '1']).command).toEqual(['--json', '1']);
        expect(sendOptions(['-h'])).toMatchObject({ help: true, command: [] });
        expect(sendOptions(['-'])).toMatchObject({ command: ['-'] });
    });

    it('refuses an option of its own written without its value', () => {
        expect(() => sendOptions(['--workspace'])).toThrow(UsageError);
    });
});
