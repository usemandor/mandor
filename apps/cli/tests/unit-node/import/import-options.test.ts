import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { importOptions } from '../../../src/import/import-options.js';

describe('the options of mandor import', () => {
    it('reads the paths, the workspace and what to do with the plan', () => {
        expect(
            importOptions([
                'openapi.yaml',
                'more.yaml',
                '--workspace',
                'Payments',
                '--prune',
                '--dry-run',
                '--json',
                '--origin',
                'Work',
            ]),
        ).toEqual({
            paths: ['openapi.yaml', 'more.yaml'],
            workspace: 'Payments',
            newWorkspace: null,
            convertScripts: false,
            prune: true,
            dryRun: true,
            json: true,
            repos: [],
            origin: 'Work',
            help: false,
        });
    });

    it('writes nothing, removes nothing and commits to the origins of the machine by default', () => {
        expect(importOptions(['spec.json', '--repo', 'a', '--repo', 'b'])).toMatchObject({
            workspace: null,
            prune: false,
            dryRun: false,
            json: false,
            repos: ['a', 'b'],
            origin: null,
        });
    });

    it('takes --new-workspace alone, for the name the document says, or with one', () => {
        expect(importOptions(['spec.json', '--new-workspace']).newWorkspace).toBe('');
        expect(importOptions(['spec.json', '--new-workspace', '--json'])).toMatchObject({
            newWorkspace: '',
            json: true,
            paths: ['spec.json'],
        });
        expect(importOptions(['spec.json', '--new-workspace', 'Shop']).newWorkspace).toBe('Shop');
        expect(importOptions(['spec.json', '--new-workspace=Shop']).newWorkspace).toBe('Shop');
    });

    it('refuses to import into a workspace and make one at once', () => {
        expect(() =>
            importOptions(['spec.json', '--workspace', 'A', '--new-workspace', 'B']),
        ).toThrow('not both');
    });

    it('converts scripts only when asked', () => {
        expect(importOptions(['spec.json']).convertScripts).toBe(false);
        expect(importOptions(['spec.json', '--convert-scripts']).convertScripts).toBe(true);
    });

    it('takes --help alone', () => {
        expect(importOptions(['-h']).help).toBe(true);
    });

    it('refuses an option it does not know as a command written wrong', () => {
        expect(() => importOptions(['spec.json', '--force'])).toThrow(UsageError);
    });
});
