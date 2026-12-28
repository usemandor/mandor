import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { folderText } from '../../../src/validate/folder-text.js';
import { captured } from '../support/test-io.js';

describe('the report of a folder as a person reads it', () => {
    it('tells each file, each stored file that cannot be read and what it comes to', () => {
        const file = {
            file: 'a.mandor.yaml',
            reportVersion: 1 as const,
            valid: true,
            formatVersion: 1,
            app: 'sync' as const,
            problems: [],
        };
        const unreadable = [{ file: 'b.yaml', reason: 'not YAML' }];
        const text = folderText(
            'repo',
            { reportVersion: 1, valid: false, files: [file], unreadable },
            captured(),
        );

        expect(text).toBe(
            `${join('repo', 'a.mandor.yaml')} is valid.\n` +
                `${join('repo', 'b.yaml')}  error  not YAML\n` +
                'repo has errors.\n',
        );
    });
});
