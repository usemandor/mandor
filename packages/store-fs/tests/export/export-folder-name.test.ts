import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { exportFolderName } from '../../src/export/export-folder-name.js';

describe('the name of the folder an export makes', () => {
    it.each([
        ['Pagos', 'Pagos'],
        ['API de Cobros — núcleo', 'API de Cobros — núcleo'],
        ['🚀🚀', '🚀🚀'],
        ['.hidden', '.hidden'],
    ])('keeps %j as it reads', (name, folder) => {
        expect(exportFolderName(name, 'Bruno')).toBe(folder);
    });

    it.each([
        ['Pagos/Cobros', 'Pagos Cobros'],
        ['API: pagos', 'API pagos'],
        ['pagos / cobros', 'pagos cobros'],
        ['a\\b:c*d?e"f<g>h|i', 'a b c d e f g h i'],
        ['<Pagos>', 'Pagos'],
        ['tab\there', 'tab here'],
        ['Pagos. . ', 'Pagos'],
    ])('leaves a space in %j for what Windows does not allow', (name, folder) => {
        expect(exportFolderName(name, 'Bruno')).toBe(folder);
    });

    it.each(['', '.', '..', '...', '   ', '/\\', '*?'])(
        'takes the name of the format when nothing is left of %j',
        (name) => {
            expect(exportFolderName(name, 'Bruno')).toBe('Bruno');
        },
    );

    it.each([
        ['CON', 'CON_'],
        ['nul', 'nul_'],
        ['com1.backup', 'com1_.backup'],
        ['LPT9 .x', 'LPT9_.x'],
        ['console', 'console'],
    ])('steps aside from the devices of Windows: %j', (name, folder) => {
        expect(exportFolderName(name, 'Bruno')).toBe(folder);
    });

    it('cuts a name that does not fit, between letters, and it can still be made', async () => {
        const folder = await mkdtemp(join(tmpdir(), 'mandor-name-'));
        const long = exportFolderName('漢'.repeat(300), 'Bruno');
        const dotted = exportFolderName(`${'a'.repeat(249)}.b`, 'Bruno');

        await mkdir(join(folder, `${long} 9999`));

        expect(long).toBe('漢'.repeat(83));
        expect(dotted).toBe('a'.repeat(249));
        await rm(folder, { recursive: true, maxRetries: 10, force: true });
    });
});
