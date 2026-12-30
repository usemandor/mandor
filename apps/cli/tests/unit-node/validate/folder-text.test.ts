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
        const report = { reportVersion: 1 as const, valid: false, files: [file], unreadable };
        const text = folderText(
            'repo',
            { ...report, missingModels: [], brokenExamples: [] },
            false,
            captured(),
        );

        expect(text).toBe(
            `${join('repo', 'a.mandor.yaml')} is valid.\n` +
                `${join('repo', 'b.yaml')}  error  not YAML\n` +
                'repo has errors.\n',
        );
    });

    it('tells each call to a model that is not there, as a warning or, strict, an error', () => {
        const missingModels = [
            {
                file: 'a.yaml',
                item: 'Shop/a/GET /a',
                at: '/bodySchema',
                name: 'Ordr',
                similar: 'Order',
            },
            { file: 'b.yaml', item: 'Cart', at: '/schema', name: 'Cart' },
        ];
        const found = {
            reportVersion: 1 as const,
            files: [],
            unreadable: [],
            missingModels,
            brokenExamples: [],
        };

        expect(folderText('repo', { ...found, valid: true }, false, captured())).toBe(
            `Shop/a/GET /a  warning  /bodySchema  No model is named "Ordr". Did you mean "Order"?\n` +
                `Cart  warning  /schema  No model is named "Cart".\n` +
                'repo is valid.\n',
        );
        expect(folderText('repo', { ...found, valid: false }, true, captured())).toContain(
            '  error  /schema  ',
        );
    });

    it('tells each call to a shared response that is not there', () => {
        const missingResponses = [
            { item: 'Shop/a/Add', at: '/examples/NotFond', name: 'NotFond', similar: 'NotFound' },
        ];
        const found = {
            reportVersion: 1 as const,
            valid: true,
            files: [],
            unreadable: [],
            missingModels: [],
            brokenExamples: [],
            missingResponses,
        };

        expect(folderText('repo', found, false, captured())).toBe(
            'Shop/a/Add  warning  /examples/NotFond  No response is named "NotFond". Did you mean "NotFound"?\n' +
                'repo is valid.\n',
        );
    });
});
