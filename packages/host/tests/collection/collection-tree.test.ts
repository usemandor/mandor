import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { collectionDir } from '@mandor/store-fs';
import { beforeEach, describe, expect, it } from 'vitest';

import { createNoticeOutbox } from '../../src/notice/raise-notice.js';
import { forgetToldFiles } from '../../src/notice/file-notice.js';
import { spyWindow } from '../../src/testing/handler-harness.js';
import { mountedWorkspace, WORKSPACE } from './support/mounted-workspace.js';

const window = spyWindow();
const logged: string[] = [];
const notices = createNoticeOutbox(window);
const { part, repo, tree } = mountedWorkspace({
    notices,
    logger: {
        log: (_level, message) => {
            logged.push(message);
        },
        flush: () => Promise.resolve(),
    },
});

describe('reading a collection with a file that cannot be read', () => {
    it('keeps the rest of the tree, tells the name it carries to the window and the path to the log', async () => {
        const broken = join(collectionDir(repo(), WORKSPACE.workspaceId), 'pedidos', 'roto.yaml');

        await writeFile(broken, 'name: Pedido roto\nurl: [unclosed\n', 'utf8');

        const answer = await tree(WORKSPACE);

        expect(answer).toMatchObject({ ok: true });
        expect(window.sent).toHaveLength(1);
        expect(window.sent[0]?.[1]).toMatchObject({
            code: 'files-unreadable',
            params: { count: 1, names: ['Pedido roto'] },
        });
        expect(JSON.stringify(window.sent)).not.toContain(repo());
        expect(JSON.stringify(window.sent)).not.toContain('pedidos/roto');
        expect(logged.join('\n')).toContain(broken);
    });
});

describe('reading again what changed in a collection', () => {
    it('answers the collections the window does not keep and every one that stands', async () => {
        const whole = await tree(WORKSPACE);
        const lacking = await part({ ...WORKSPACE, kept: ['gone'] });
        const kept = await part({ ...WORKSPACE, kept: ['pedidos'] });

        expect(lacking).toEqual({
            ok: true,
            value: { standing: ['pedidos'], nodes: whole.ok ? whole.value : null },
        });
        expect(kept).toEqual({ ok: true, value: { standing: ['pedidos'], nodes: [] } });
    });

    it('tells a file it cannot read like the whole tree does', async () => {
        const before = window.sent.length;
        const file = join(collectionDir(repo(), WORKSPACE.workspaceId), 'pedidos', 'otro.yaml');

        await writeFile(file, 'name: Otro roto\nurl: [unclosed\n', 'utf8');
        await part({ ...WORKSPACE, kept: [] });

        expect(window.sent).toHaveLength(before + 1);
        expect(logged.join('\n')).toContain(file);
    });
});

describe('a file of a collection that was put right', () => {
    const GOOD = 'kind: message\nname: Arreglado\n';
    const BROKEN_DOS = 'name: Dos\nurl: [unclosed\n';

    beforeEach(() => {
        forgetToldFiles(notices);
    });

    function fileOf(name: string): string {
        return join(collectionDir(repo(), WORKSPACE.workspaceId), name);
    }

    async function putRight(names: readonly string[]): Promise<void> {
        for (const name of names) {
            await writeFile(fileOf(name), GOOD, 'utf8');
        }
    }

    it('leaves the count of the whole tree, and is told again if it breaks again', async () => {
        await writeFile(fileOf('pedidos/dos.yaml'), BROKEN_DOS, 'utf8');
        await tree(WORKSPACE);
        await putRight(['pedidos/dos.yaml']);
        await tree(WORKSPACE);
        await writeFile(fileOf('pedidos/dos.yaml'), BROKEN_DOS, 'utf8');
        const before = window.sent.length;

        await tree(WORKSPACE);

        expect(window.sent).toHaveLength(before + 1);
        expect(window.sent.at(-1)?.[1]).toMatchObject({ params: { count: 1, names: ['Dos'] } });
    });

    it('leaves the count of a partial read only when its collection was read', async () => {
        await mkdir(fileOf('envios'), { recursive: true });
        await writeFile(fileOf('envios/uno.yaml'), 'name: Uno\nurl: [unclosed\n', 'utf8');
        await writeFile(fileOf('pedidos/dos.yaml'), BROKEN_DOS, 'utf8');
        await tree(WORKSPACE);
        await putRight(['envios/uno.yaml', 'pedidos/dos.yaml']);
        await part({ ...WORKSPACE, kept: ['envios'] });
        await writeFile(fileOf('pedidos/dos.yaml'), BROKEN_DOS, 'utf8');
        const before = window.sent.length;

        await part({ ...WORKSPACE, kept: ['envios'] });

        // `envios` was not read again: what was told of it stands until it is.
        expect(window.sent).toHaveLength(before + 1);
        expect(window.sent.at(-1)?.[1]).toMatchObject({
            params: { count: 2, names: ['Dos', 'Uno'] },
        });
    });
});
