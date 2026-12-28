import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { blobNames, type NamedFile } from '../../src/history/blob-names.js';
import { blobOf, CREATE, GUIDE, origins, saved, WS } from '../support/origin.js';

const origin = origins();

/** Saves the texts and names each by its blob, in the order given. */
async function filesHolding(root: string, texts: Record<string, string>): Promise<NamedFile[]> {
    await saved(root, texts);

    return Promise.all(
        Object.keys(texts).map(async (path) => ({ path, blob: await blobOf(root, path) })),
    );
}

async function namesOf(
    root: string,
    texts: Record<string, string>,
): Promise<(string | undefined)[]> {
    const files = await filesHolding(root, texts);
    const names = await blobNames(root, files);

    return files.map((file) => names.get(file.blob));
}

describe('the names the texts of the history carry', () => {
    it('reads the name at the top of a yaml, never one further in', async () => {
        const { root } = await origin();

        expect(
            await namesOf(root, {
                [CREATE]: 'name: "Pedido: nuevo"\nurl: https://api.test\n',
                [`${WS}/environments/dev.yaml`]: 'id: dev\nvariables:\n  - name: token\n',
                [`${WS}/connections/live.graphql`]: 'name: NotAName\n',
            }),
        ).toEqual(['Pedido: nuevo', undefined, undefined]);
    });

    it('reads the title of each doc, more of them than are read at once', async () => {
        const { root } = await origin();
        const titles = Array.from({ length: 11 }, (_, at) => `Guía ${String(at)}`);
        const docs = titles.map((title, at) => [
            `${WS}/docs/g${String(at)}.md`,
            `---\ntitle: ${title}\n---\n`,
        ]);

        expect(await namesOf(root, Object.fromEntries(docs) as Record<string, string>)).toEqual(
            titles,
        );
    });

    it('names every one of more texts than one call of git looks through', async () => {
        const { root } = await origin();
        const names = Array.from({ length: 130 }, (_, at) => `Request ${String(at)}`);
        const texts = names.map((name, at) => [
            `${WS}/collections/orders/r${String(at)}.yaml`,
            `name: ${name}\n`,
        ]);

        expect(await namesOf(root, Object.fromEntries(texts) as Record<string, string>)).toEqual(
            names,
        );
    });

    it('reads the same whatever the person set up for their own searches', async () => {
        const { root } = await origin();

        await run(['config', 'grep.lineNumber', 'true'], root);
        await run(['config', 'grep.column', 'true'], root);
        await run(['config', 'grep.patternType', 'fixed'], root);

        expect(
            await namesOf(root, {
                [CREATE]: 'name: Otra\n',
                [GUIDE]: '---\ntitle: Nueva\n---\n',
            }),
        ).toEqual(['Otra', 'Nueva']);
    });

    it('answers nothing for no texts', async () => {
        const { root } = await origin();

        expect(await blobNames(root, [])).toEqual(new Map());
    });
});
