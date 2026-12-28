import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FormatInputError, type InteropCodec, type InteropFormat } from '@mandor/interop-core';
import { openapiFormat } from '@mandor/interop-formats';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { APP_IMPORTS } from '../../../src/import/app-imports.js';
import { importDocument } from '../../../src/import/import-document.js';
import { SHOP_OPENAPI } from '../support/shop-openapi.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-import-doc-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

const REQUEST = APP_IMPORTS.request.formats;

/** The signal of a run nobody cuts. */
const ON = new AbortController().signal;

/** A format that takes any file, covers what it is told and reads as the codec it is given. */
function anyFile(fields: Partial<InteropFormat>, codec: Partial<InteropCodec> = {}): InteropFormat {
    return {
        ...openapiFormat,
        label: 'Plain',
        sniff: () => true,
        load: () =>
            Promise.resolve({
                read: () => Promise.resolve({ name: 'Plain', resources: [] }),
                documentsOf: () => [],
                textOf: () => '',
                ...codec,
            }),
        ...fields,
    };
}

describe('the document an import reads', () => {
    it('reads a file with the first format of the app that recognizes it', async () => {
        await writeFile(join(dir, 'openapi.yaml'), SHOP_OPENAPI);

        const { format, read } = await importDocument(
            [join(dir, 'openapi.yaml')],
            REQUEST,
            'Mandor Request',
            ON,
        );

        expect(format.label).toBe('OpenAPI');
        expect(read.name).toBe('Shop');
        expect(read.resources.map((resource) => resource.name)).toContain('List orders');
    });

    it('reads a folder whole, as when it is picked in the window', async () => {
        await mkdir(join(dir, 'spec'));
        await writeFile(join(dir, 'spec', 'openapi.yaml'), SHOP_OPENAPI);

        const { read } = await importDocument([join(dir, 'spec')], REQUEST, 'Mandor Request', ON);

        expect(read.name).toBe('Shop');
    });

    /** Ctrl+C in a folder of thousands of files stops the read, and says the run was cut. */
    it('stops reading when the run is cut, and says it was cut, not written wrong', async () => {
        const cut = new AbortController();

        await writeFile(join(dir, 'openapi.yaml'), SHOP_OPENAPI);
        cut.abort();

        await expect(
            importDocument([join(dir, 'openapi.yaml')], REQUEST, 'Mandor Request', cut.signal),
        ).rejects.toMatchObject({ name: 'AbortError' });
        await expect(
            importDocument([join(dir, 'openapi.yaml')], REQUEST, 'Mandor Request', cut.signal),
        ).rejects.toBeInstanceOf(DOMException);
    });

    it('takes a path that cannot be read as the command written wrong', async () => {
        const missing = join(dir, 'missing.yaml');

        await expect(importDocument([missing], REQUEST, 'Mandor Request', ON)).rejects.toThrow(
            new UsageError(`import cannot read "${missing}".`),
        );
        await expect(importDocument([], REQUEST, 'Mandor Request', ON)).rejects.toThrow(UsageError);
    });

    /** An agent can hand over a capture of gigabytes: the command says the limits and reads none. */
    it('refuses a file past what an import reads, saying the limits', async () => {
        const huge = join(dir, 'capture.har');

        // Sparse: the size is there and the disk holds nothing.
        await writeFile(huge, '', 'utf8');
        await truncate(huge, 256 * 1024 * 1024 + 1);

        await expect(importDocument([huge], REQUEST, 'Mandor Request', ON)).rejects.toThrow(
            new UsageError(
                `import reads up to 256 MB a file and 1 GB in all: "${huge}" holds more.`,
            ),
        );
    });

    it('names what the app imports when no format recognizes the files', async () => {
        await writeFile(join(dir, 'notes.txt'), 'just words');

        await expect(
            importDocument([join(dir, 'notes.txt')], REQUEST, 'Mandor Request', ON),
        ).rejects.toThrow(
            'Mandor Request imports none of this. It imports OpenAPI, Postman, Insomnia, Bruno, HAR.',
        );
    });

    it('sends a format that only makes whole workspaces to --new-workspace', async () => {
        await writeFile(join(dir, 'bundle.json'), '{}');

        await expect(
            importDocument(
                [join(dir, 'bundle.json')],
                [anyFile({ scopes: ['workspace'] })],
                'Mandor Request',
                ON,
            ),
        ).rejects.toThrow(
            'A Plain document makes a workspace of its own: import it in Mandor Request, or into a new workspace (--new-workspace, or newWorkspace from an agent).',
        );
    });

    /** A document its format refuses is no command written wrong: the run failed, with every reason. */
    it('tells every problem of a document its format refuses, as a failure', async () => {
        const refusing = anyFile(
            {},
            { read: () => Promise.reject(new FormatInputError(['no info', 'no paths'])) },
        );

        await writeFile(join(dir, 'bad.yaml'), 'openapi: 3.0.3');

        const read = importDocument([join(dir, 'bad.yaml')], [refusing], 'Mandor Request', ON);

        await expect(read).rejects.toThrow(
            'The Plain document cannot be imported:\n  no info\n  no paths',
        );
        await expect(read).rejects.not.toBeInstanceOf(UsageError);
    });

    it('lets any other error of the parser through as it came', async () => {
        const broken = anyFile({}, { read: () => Promise.reject(new Error('parser broke')) });

        await writeFile(join(dir, 'odd.yaml'), 'x: 1');

        await expect(
            importDocument([join(dir, 'odd.yaml')], [broken], 'Mandor Request', ON),
        ).rejects.toThrow('parser broke');
    });
});

describe('a document that cannot be read to its end', () => {
    it.each([
        ['cut.json', '{"openapi": "3.0.0",\n"info": {"title": "x', 'is cut off at line 2 (JSON)'],
        ['broken.json', '{"openapi": "3.0.0",\n"info": }\n}', 'has an error at line 2 (JSON)'],
    ])('says where %s stops, not that it is of no format', async (name, text, said) => {
        await writeFile(join(dir, name), text);

        await expect(
            importDocument([join(dir, name)], REQUEST, 'Mandor Request', ON),
        ).rejects.toThrow(said);
    });

    it('says it too of one its format recognizes and then cannot read', async () => {
        const refusing = anyFile({}, { read: () => Promise.reject(new Error('boom')) });

        await writeFile(join(dir, 'cut.json'), '{"a": 1,');

        await expect(
            importDocument([join(dir, 'cut.json')], [refusing], 'Mandor Request', ON),
        ).rejects.toThrow('is cut off at line 1 (JSON)');
    });
});
