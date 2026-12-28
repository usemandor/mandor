import { execFileSync } from 'node:child_process';

import { run } from '../../src/git/run.js';

function data(text: string): string {
    return `data ${String(Buffer.byteLength(text))}\n${text}\n`;
}

/**
 * Saves `count` changes to one request on top of the branch, in one process of git: made one by
 * one they would take longer than the whole suite.
 */
export async function manyChanges(root: string, path: string, count: number): Promise<void> {
    const changes = Array.from({ length: count }, (_, at) => {
        const from = at === 0 ? 'from refs/heads/main^0\n' : '';
        const text = `name: Crear pedido\nurl: https://api.test/${String(at)}\n`;

        return [
            'commit refs/heads/main\n',
            `committer Tess <tess@test.dev> ${String(1_700_000_000 + at)} +0000\n`,
            data('update files'),
            from,
            `M 100644 inline ${path}\n`,
            data(text),
        ].join('');
    });

    execFileSync('git', ['fast-import', '--quiet'], { cwd: root, input: changes.join('') });
    await run(['reset', '--hard', '--quiet'], root);
}
