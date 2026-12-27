import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { exportOptions } from '../../../src/export/export-options.js';

describe('the options of mandor export', () => {
    it('reads what to take out, in which format, and where it goes', () => {
        expect(
            exportOptions([
                'Payments/Orders',
                '--format',
                'openapi',
                '--tags',
                'a,b',
                '--tags',
                'c',
                '--exclude-tags',
                'slow',
                '--out',
                'openapi.yaml',
                '--repo',
                'one',
                '--repo',
                'two',
                '--origin',
                'Work',
            ]),
        ).toEqual({
            address: 'Payments/Orders',
            id: null,
            format: 'openapi',
            tags: ['a', 'b', 'c'],
            excludeTags: ['slow'],
            out: 'openapi.yaml',
            check: false,
            repos: ['one', 'two'],
            origin: 'Work',
            title: null,
            docVersion: null,
            envs: [],
            docs: [],
            connections: [],
            without: [],
            variables: 'keep',
            jsonDocument: false,
            help: false,
        });
    });

    it('reads how the delivery is tailored', () => {
        expect(
            exportOptions([
                'Payments',
                '--format',
                'openapi',
                '--title',
                'Payments API',
                '--doc-version',
                '3.1.0',
                '--env',
                'Production',
                '--env',
                'Staging',
                '--without',
                'variables,scripts',
                '--without',
                'docs',
            ]),
        ).toMatchObject({
            title: 'Payments API',
            docVersion: '3.1.0',
            envs: ['Production', 'Staging'],
            without: ['scripts', 'docs', 'variables'],
        });
    });

    it('refuses a part that is not one, and lists the ones that are', () => {
        const bad = ['Payments', '--format', 'openapi', '--without', 'scripts,auth'];

        expect(() => exportOptions(bad)).toThrow(UsageError);
        expect(() => exportOptions(bad)).toThrow(
            '--without takes scripts, examples, docs, environments, variables; "auth" is none of them.',
        );
    });

    it('refuses to keep environments and to leave them out at once', () => {
        const both = [
            'Payments',
            '--format',
            'openapi',
            '--env',
            'Local',
            '--without',
            'environments',
        ];

        expect(() => exportOptions(both)).toThrow(
            '--env keeps environments and --without environments drops them: pick one.',
        );
    });

    it('reads the docs and the connections that come out, a whole name each', () => {
        expect(
            exportOptions([
                'Payments/Orders',
                '--format',
                'asyncapi',
                '--doc',
                'Getting started',
                '--doc',
                'Errors, and what they mean',
                '--connection',
                'Live',
            ]),
        ).toMatchObject({
            docs: ['Getting started', 'Errors, and what they mean'],
            connections: ['Live'],
        });
    });

    it('refuses to keep docs and to leave them out at once', () => {
        const both = ['Payments', '--format', 'openapi', '--doc', 'Intro', '--without', 'docs'];

        expect(() => exportOptions(both)).toThrow(
            '--doc keeps docs and --without docs drops them: pick one.',
        );
    });

    it('reads --check, which needs a file to compare with', () => {
        const ask = ['Payments', '--format', 'openapi'];

        expect(exportOptions([...ask, '--out', 'openapi.yaml', '--check']).check).toBe(true);
        expect(() => exportOptions([...ask, '--check'])).toThrow(
            '--check compares with the file --out names: write --out <path>.',
        );
        expect(() => exportOptions([...ask, '--out', '-', '--check'])).toThrow(UsageError);
        expect(exportOptions(['--help', '--check']).help).toBe(true);
    });

    it('reads an id in place of an address', () => {
        expect(exportOptions(['--id', 'payments/orders', '--format', 'postman'])).toMatchObject({
            address: null,
            id: 'payments/orders',
        });
    });

    it('asks for the format, and names the ones that are written', () => {
        expect(() => exportOptions(['Payments'])).toThrow(UsageError);
        expect(() => exportOptions(['Payments'])).toThrow(
            'Name the format to write with --format: openapi, postman, insomnia, bruno, mandor, asyncapi.',
        );
    });

    it('needs no format to print its help', () => {
        expect(exportOptions(['--help'])).toMatchObject({ help: true, format: '' });
        expect(exportOptions(['-h']).help).toBe(true);
    });

    it('keeps the variables as written unless asked to resolve them, and takes JSON', () => {
        const plain = exportOptions(['Payments', '--format', 'openapi']);
        const asked = exportOptions([
            'Payments',
            '--format',
            'openapi',
            '--variables',
            'resolve',
            '--json-document',
        ]);

        expect([plain.variables, plain.jsonDocument]).toEqual(['keep', false]);
        expect([asked.variables, asked.jsonDocument]).toEqual(['resolve', true]);
    });

    it('refuses a word of --variables that is none, and JSON into a YAML file', () => {
        const run = (...args: string[]) =>
            exportOptions(['Payments', '--format', 'openapi', ...args]);

        expect(() => run('--variables', 'fill')).toThrow('--variables takes keep or resolve');
        expect(() => run('--json-document', '--out', 'api.yaml')).toThrow('name a .json file');
    });

    it('takes one address, and no option it does not know', () => {
        expect(() => exportOptions(['A', 'B', '--format', 'openapi'])).toThrow(
            'export takes one address, not 2: quote one that has spaces.',
        );
        expect(() => exportOptions(['A', '--format', 'openapi', '--nope'])).toThrow(UsageError);
    });
});
