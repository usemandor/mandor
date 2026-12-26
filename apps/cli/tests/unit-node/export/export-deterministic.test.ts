import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { exportFiles } from '../../../src/export/export-files.js';
import { writtenFormats } from '../../../src/import/app-imports.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { EVERY, seedChat, seedExportable, targetOf } from '../support/export-seed.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedExportable(fixture);
    await seedChat(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

/** The files of one export, as `path` and the bytes of its text, in the order they are written. */
async function bytesOf(address: string, format: string): Promise<[string, string][]> {
    const { files } = await exportFiles(await targetOf(fixture, address), { ...EVERY, format });

    return files.map(({ path, text }) => [path, Buffer.from(text, 'utf8').toString('base64')]);
}

/**
 * `--check` is only worth anything if the same workspace writes the same bytes every time: no
 * date, no id minted on the way out, no order that follows a hash.
 */
describe('exporting the same workspace twice', () => {
    it.each(['request', 'realtime'] as const)(
        'writes the same bytes in every format Mandor %s writes',
        async (app) => {
            const address = app === 'request' ? 'Payments' : 'Chat';

            for (const { id } of writtenFormats(app)) {
                const first = await bytesOf(address, id);

                expect(await bytesOf(address, id), `${id} of ${address}`).toEqual(first);
                expect(first.length, `${id} of ${address}`).toBeGreaterThan(0);
            }
        },
    );

    it('writes the same bytes for a folder of a collection in OpenAPI', async () => {
        const first = await bytesOf('Payments/Orders/Public', 'openapi');

        expect(await bytesOf('Payments/Orders/Public', 'openapi')).toEqual(first);
    });
});
