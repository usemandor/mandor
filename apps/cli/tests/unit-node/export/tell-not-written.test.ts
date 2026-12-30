import type { WorkspaceData } from '@mandor/interop-core';
import { asyncapiFormat, openapiFormat } from '@mandor/interop-formats';
import { describe, expect, it } from 'vitest';

import { exportReport } from '../../../src/export/export-report.js';
import { tellNotWritten } from '../../../src/export/tell-not-written.js';
import { testIo } from '../support/test-io.js';

const FEED: WorkspaceData = {
    name: 'Shop',
    connections: [
        {
            id: 'c',
            name: 'Feed',
            transport: 'websocket',
            url: 'wss://a.test',
            headers: [],
            environmentId: null,
            auth: { type: 'bearer', token: 'sk-live-1234' },
            autoConnect: true,
        },
    ],
    environments: [],
    globals: [],
    docs: [],
    collections: [],
};

describe('what an export says did not fit', () => {
    it('names the connection whose credentials and settings stay out, and no value', () => {
        const { io, err } = testIo(['export'], {});

        tellNotWritten(io, asyncapiFormat, exportReport(FEED, asyncapiFormat));

        expect(err.text()).toContain('Written without its credentials: Feed.');
        expect(err.text()).toContain('Written without its connection settings: Feed.');
        expect(err.text()).not.toContain('sk-live-1234');
    });

    it('names what was left out and what of the person the file lacks, and no other loss', () => {
        const { io, err } = testIo(['export'], {});

        tellNotWritten(io, openapiFormat, {
            operations: 1,
            notWritten: [{ why: 'routeNotWritten', names: ['Shop / list'], more: 2 }],
            partly: [
                { why: 'operationIdRepeated', names: ['Shop / copy'] },
                { why: 'headersCopied', names: ['Shop / other'] },
                { why: 'summaryDropped', names: ['Shop / list'] },
                { why: 'operationIdDropped', names: ['Shop / find'] },
            ],
        });

        expect(err.text()).toMatch(/^Not written: Shop \/ list and 2 more\. OpenAPI writes one/u);
        expect(err.text()).toContain('Written with an operationId from its route: Shop / copy.');
        expect(err.text()).toContain('Written without its summary: Shop / list.');
        expect(err.text()).toContain('Written without its operationId: Shop / find.');
        expect(err.text()).not.toContain('Shop / other');
    });

    it('says how to have the examples a variable leaves out', () => {
        const { io, err } = testIo(['export'], {});

        tellNotWritten(io, openapiFormat, {
            operations: 1,
            notWritten: [],
            partly: [{ why: 'unresolvedExamples', names: ['Shop / list'] }],
        });

        expect(err.text()).toContain(
            '`--variables resolve` writes the value, except that of a secret.',
        );
    });

    it.each([
        ['unresolvedExamples', 'Written without some of its examples'],
        ['tagsDropped', 'Written without its tags'],
        ['scriptsNotCarried', 'Written without its scripts'],
        ['settingsDropped', 'Written without some of its settings'],
        ['headersNotParameters', 'Written without some of its headers'],
        ['authNotWritten', 'Written without its auth'],
        ['authDetailsDropped', 'Written without part of its auth'],
        ['authValuesDropped', 'Written without its credentials'],
        ['authInEachOperation', 'Written in each operation without its credentials'],
        ['authOnceInDocument', 'Written once for the document without its credentials'],
        ['formFieldDetailsDropped', 'Written without part of its body fields'],
        ['repeatedNamesGrouped', 'Written with its repeated names together'],
        ['bodyTextRewritten', 'Written with its body as a value'],
        ['docFoldersDropped', 'Written without its folder of docs'],
        ['connectionAuthDropped', 'Written without its auth'],
        ['connectionCredentialsDropped', 'Written without its credentials'],
        ['connectionDialingDropped', 'Written without its connection settings'],
    ])('says what %s leaves out', (why, head) => {
        const { io, err } = testIo(['export'], {});

        tellNotWritten(io, openapiFormat, {
            operations: 1,
            notWritten: [],
            partly: [{ why, names: ['Shop / list'] }],
        });

        expect(err.text()).toMatch(
            new RegExp(`^${head}: Shop / list\\. [^{]*OpenAPI[^{]*\\.\n$`, 'u'),
        );
    });

    it.each([
        'rowsOnWhenRequired',
        'baseUrlReplaced',
        'workspaceNameDropped',
        'environmentAsServer',
    ])('says nothing of %s, which takes nothing the person wrote', (why) => {
        const { io, err } = testIo(['export'], {});

        tellNotWritten(io, openapiFormat, {
            operations: 1,
            notWritten: [],
            partly: [{ why, names: ['Shop / list'] }],
        });

        expect(err.text()).toBe('');
    });
});
