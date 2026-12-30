import type { WorkspaceData } from '@mandor/interop-core';
import { openapiFormat } from '@mandor/interop-formats';
import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { exportReport } from '../../../src/export/export-report.js';

function request(name: string, path: string): CollectionItem {
    return {
        kind: 'request',
        name,
        tags: [],
        body: { method: 'GET', url: `http://a.test${path}` },
    };
}

function workspaceWith(items: CollectionItem[]): WorkspaceData {
    return {
        name: 'Shop',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            { name: 'Orders', settings: { variables: [], headers: [] }, folders: [], items },
        ],
    };
}

describe('what an export tells of the document it wrote', () => {
    it('counts what it carries and names what did not leave, by reason', () => {
        const report = exportReport(
            workspaceWith([request('List', '/orders'), request('Again', '/orders')]),
            openapiFormat,
        );

        expect(report.operations).toBe(1);
        expect(report.notWritten).toEqual([
            { why: 'routeNotWritten', names: ['Orders/GET Again'] },
        ]);
    });

    it('lists a few names of a long list and counts the rest', () => {
        const repeated = Array.from({ length: 23 }, (_, index) =>
            request(`Copy ${String(index)}`, '/orders'),
        );
        const [left] = exportReport(workspaceWith(repeated), openapiFormat).notWritten;

        expect(left?.names).toHaveLength(20);
        expect(left?.more).toBe(2);
    });
});
