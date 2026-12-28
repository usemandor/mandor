import { describe, expect, it } from 'vitest';

import { changeTexts } from '../../src/history/change-texts.js';
import type { ChangedFile } from '../../src/history/history-entry.js';
import { readChange } from '../../src/history/read-change.js';
import { unitFiles } from '../../src/history/unit-files.js';
import {
    committed,
    COL,
    CREATE,
    GUIDE,
    origins,
    QA,
    read,
    saved,
    SHOW,
    WS,
} from '../support/origin.js';

const origin = origins();

/** The one file of a change that has one. */
async function onlyFile(root: string, id: string): Promise<ChangedFile> {
    const [file] = await unitFiles(root, id, 0);

    if (file === undefined) {
        throw new Error('the change just saved has no file');
    }

    return file;
}

function held(value: string): string {
    return `id: qa\nname: QA\nvariables:\n  - name: token\n    enabled: true\n    secret: true\n    value: ${value}\n`;
}

describe('one change with its files', () => {
    it('says what each thing is called, where it sits and how much changed', async () => {
        const { root } = await origin();
        const id = await saved(root, {
            [CREATE]: 'name: Crear pedido\nurl: https://api.test/v2\nmethod: POST\n',
            [SHOW]: null,
            [GUIDE]: '---\ntitle: Guía de inicio\n---\n\nAdiós\n',
        });

        const change = await readChange(root, id);

        expect(change).toMatchObject({ added: 2, removed: 4, unsynced: false });
        expect(change?.files).toMatchObject([
            {
                mark: 'modified',
                kind: 'request',
                name: 'Crear pedido',
                method: 'POST',
                workspace: 'Tienda',
                collection: 'Pedidos',
                added: 1,
                removed: 1,
            },
            { mark: 'deleted', name: 'Ver pedido', collection: 'Pedidos' },
            { mark: 'modified', kind: 'doc', name: 'Guía de inicio', collection: '' },
        ]);
    });

    it('lists a moved file once, with where it came from', async () => {
        const { root } = await origin();
        const text = await read(root, SHOW);
        const moved = `${COL}/done/show.yaml`;
        const id = await saved(root, { [SHOW]: null, [moved]: text });

        const change = await readChange(root, id);
        const files = await unitFiles(root, id, 0);

        expect(change?.files).toMatchObject([{ mark: 'moved', name: 'Ver pedido' }]);
        expect(files.map((file) => file.path)).toEqual([SHOW, moved]);
        expect(await unitFiles(root, id, 7)).toEqual([]);
    });

    it('reads a deleted workspace by the names it had', async () => {
        const { root } = await origin();
        const id = await saved(root, { [`${WS}/`]: null, 'globals.yaml': 'variables: []\n' });

        const change = await readChange(root, id);

        expect(change?.files.find((file) => file.kind === 'request')).toMatchObject({
            workspace: 'Tienda',
            collection: 'Pedidos',
        });
        expect(change?.files.find((file) => file.kind === 'globals')).toMatchObject({
            workspace: '',
            name: '',
        });
    });

    it('is null for a change the repo does not have', async () => {
        const { root } = await origin();

        expect(await readChange(root, '0'.repeat(40))).toBeNull();
        expect(await unitFiles(root, '0'.repeat(40), 0)).toEqual([]);
    });
});

describe('the texts of a file of a change', () => {
    it('gives the text before and after, and none for a side there was not', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });
        const file = await onlyFile(root, id);

        expect(await changeTexts(root, file)).toEqual({
            before: 'name: Ver pedido\nurl: https://api.test/orders/1\n',
            after: null,
        });
    });

    it('never carries the value of a secret variable', async () => {
        const { root } = await origin();

        await committed(root, { [QA]: held('s3cr3t') });

        const id = await committed(root, { [QA]: held('0th3r') });
        const texts = await changeTexts(root, await onlyFile(root, id));

        expect(texts).toEqual({ before: held('""'), after: held('""') });
    });

    it('gives nothing of a text that marks a secret and cannot be read', async () => {
        const { root } = await origin();
        const id = await committed(root, {
            [QA]: 'variables:\n  - secret: true\n value: s3cr3t\n',
        });
        const file = await onlyFile(root, id);

        expect(await changeTexts(root, file)).toEqual({ before: null, after: null });
    });
});
