import type { WorkspaceData } from '@mandor/interop-core';
import type { Workspace } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { exportValues } from '../../../src/export/export-values.js';

function environment(id: string, name: string, host: string) {
    return {
        id,
        name,
        variables: [{ name: 'host', value: host, enabled: true, secret: false }],
    };
}

const DATA: WorkspaceData = {
    name: 'Shop',
    connections: [],
    environments: [
        environment('local', 'Local', 'http://localhost'),
        environment('prod', 'Production', 'https://shop.test'),
    ],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'Orders',
            settings: { variables: [], headers: [] },
            folders: [],
            items: [
                {
                    kind: 'request',
                    name: 'List',
                    tags: [],
                    body: {
                        method: 'GET',
                        url: '{{host}}/{{path}}',
                        headers: [{ key: 'X-Host', value: '{{host}}', enabled: true }],
                    },
                },
            ],
        },
    ],
};

const WORKSPACE = { name: 'Shop', defaultEnvironment: 'prod' } as Workspace;

function urlWritten(envs: string[], variables: 'keep' | 'resolve') {
    const values = exportValues(DATA, { envs, variables }, WORKSPACE);
    const written = values.written(DATA);

    const body = written.collections[0]?.items[0]?.body;

    return {
        ...(body as { url: string; headers: { value: string }[] }),
        unwritten: values.unwritten(),
    };
}

describe('the values an export writes', () => {
    it('are none when the variables are kept', () => {
        expect(urlWritten([], 'keep')).toMatchObject({
            url: '{{host}}/{{path}}',
            headers: [{ value: '{{host}}' }],
            unwritten: [],
        });
    });

    it('are those of the environment named, else of the default one', () => {
        // What stands before the path is the servers' to fill, one for each environment.
        expect(urlWritten(['Local'], 'resolve')).toMatchObject({
            url: '{{host}}/{{path}}',
            headers: [{ value: 'http://localhost' }],
            unwritten: ['path'],
        });
        expect(urlWritten([], 'resolve').headers[0]?.value).toBe('https://shop.test');
    });
});
