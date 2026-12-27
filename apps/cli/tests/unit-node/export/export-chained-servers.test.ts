import { writeEnvironment, writeItem } from '@mandor/store-fs';
import { createEnvironment } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { exportFiles } from '../../../src/export/export-files.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { EVERY, targetOf } from '../support/export-seed.js';

let fixture: CliFixture;

/** The base of the collection is another name for a variable only the environment gives. */
beforeEach(async () => {
    fixture = await startCliFixture();
    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'uat',
            name: 'Uat',
            variables: [
                {
                    name: 'authUrl',
                    value: 'https://auth.uat.test',
                    enabled: true,
                    secret: false,
                },
            ],
        }),
    );
    await fixture.file(
        'auth/collection.yaml',
        'name: Auth\nvariables:\n    - { name: baseUrl, value: "{{authUrl}}", enabled: true, secret: false }\n',
    );
    await writeItem(fixture.root, WORKSPACE, 'auth/roles', {
        kind: 'request',
        name: 'Roles',
        tags: [],
        body: { method: 'GET', url: '{{baseUrl}}/roles' },
    });
});

afterEach(async () => {
    await fixture.stop();
});

describe('exporting a base that names a variable of the environment', () => {
    it('writes the server of the environment asked, with its variables resolved', async () => {
        const target = await targetOf(fixture, 'Payments/Auth');
        const { files } = await exportFiles(target, {
            ...EVERY,
            format: 'openapi',
            variables: 'resolve',
            envs: ['Uat'],
        });
        const text = files.map((file) => file.text).join('');

        expect(text).toContain('url: https://auth.uat.test');
        expect(text).toContain('description: Uat');
    });
});
