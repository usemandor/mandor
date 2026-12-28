import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { runOptions } from '../../../src/run/run-options.js';

describe('the options of mandor run', () => {
    it('reads an address alone, every option left at what it means unwritten', () => {
        expect(runOptions(['Payments/Orders'])).toEqual({
            address: 'Payments/Orders',
            id: null,
            env: null,
            vars: [],
            files: [],
            bodyFile: null,
            tags: [],
            excludeTags: [],
            bail: false,
            strict: false,
            scripts: true,
            insecure: false,
            cacerts: [],
            json: false,
            reporters: [],
            out: null,
            repos: [],
            origin: null,
            help: false,
        });
    });

    it('reads every option, the repeatable ones in the order written, the lists split on commas', () => {
        const options = runOptions([
            ...['--id', 'payments/orders', '--env', 'Staging', '--var', 'a=1', '--var', 'b=2'],
            ...['--file', 'a=x.png', '--file', 'b=y', '--body-file', 'z.bin'],
            ...['--tags', 'smoke,fast', '--tags', 'orders', '--exclude-tags', 'slow'],
            ...['--bail', '--no-scripts', '--insecure', '--cacert', 'ca.pem', '--cacert', 'b.pem'],
            ...['--json', '--reporter', 'json', '--reporter', 'junit'],
            ...['--out', 'reports', '--repo', 'here', '--origin', 'Local', '-h'],
        ]);

        expect(options).toEqual({
            address: null,
            id: 'payments/orders',
            env: 'Staging',
            vars: ['a=1', 'b=2'],
            files: ['a=x.png', 'b=y'],
            bodyFile: 'z.bin',
            tags: ['smoke', 'fast', 'orders'],
            excludeTags: ['slow'],
            bail: true,
            strict: false,
            scripts: false,
            insecure: true,
            cacerts: ['ca.pem', 'b.pem'],
            json: true,
            reporters: ['json', 'junit'],
            out: 'reports',
            repos: ['here'],
            origin: 'Local',
            help: true,
        });
    });

    it('reads --strict, the scripts left to run', () => {
        expect(runOptions(['Payments/Orders', '--strict'])).toMatchObject({
            strict: true,
            scripts: true,
        });
    });

    /** Without scripts no test runs, so a strict run would fail every request that has any. */
    it.each([
        { args: ['Payments/Orders', '--strict', '--no-scripts'] },
        { args: ['Payments/Orders', '--no-scripts', '--strict'] },
    ])(
        'refuses $args: --strict checks what no test verifies, and --no-scripts turns the tests off',
        ({ args }) => {
            expect(() => runOptions(args)).toThrow(UsageError);
            expect(() => runOptions(args)).toThrow(
                '--strict checks requests no test verifies; --no-scripts turns the tests off. Use one.',
            );
        },
    );

    it.each([
        { args: ['--colour'] },
        { args: ['Payments', '--env'] },
        { args: ['Payments', '--json=yes'] },
        { args: ['Payments/Orders', 'Payments/List'] },
    ])('refuses $args as a command written wrong', ({ args }) => {
        expect(() => runOptions(args)).toThrow(UsageError);
    });
});
