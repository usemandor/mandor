import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    adoptDraftGrants,
    dropWorkspaceGrants,
    forgetLocalFile,
    grantLocalFile,
    localFileSource,
    moveLocalGrants,
} from '../../src/body-file/local-grants.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-grants-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const IN_UPLOAD = { workspaceId: 'w1', itemPath: 'shop/files/upload' };

function grant(itemPath: string | null, id = 'a1', workspaceId = 'w1') {
    return grantLocalFile(root, { workspaceId, itemPath, id, path: '/home/me/tea.png' });
}

describe('the files of this machine a request sends', () => {
    it('answers where a file is only to the request it was chosen in', async () => {
        await grant(IN_UPLOAD.itemPath);

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.toBe('/home/me/tea.png');
        await expect(
            localFileSource(root, { ...IN_UPLOAD, itemPath: 'shop/files/other' }, 'a1'),
        ).resolves.toBeNull();
        await expect(
            localFileSource(root, { ...IN_UPLOAD, workspaceId: 'w2' }, 'a1'),
        ).resolves.toBeNull();
        await expect(
            localFileSource(root, { ...IN_UPLOAD, itemPath: null }, 'a1'),
        ).resolves.toBeNull();
    });

    it('keeps the last one chosen for a field, and forgets it when asked', async () => {
        await grant(IN_UPLOAD.itemPath);
        await grantLocalFile(root, { ...IN_UPLOAD, id: 'a1', path: '/home/me/coffee.png' });

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.toBe('/home/me/coffee.png');
        await expect(
            readFile(join(root, '.mandor', 'local-files.json'), 'utf8'),
        ).resolves.not.toContain('tea.png');

        await forgetLocalFile(root, { ...IN_UPLOAD, itemPath: 'shop/other' }, 'a1');
        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.not.toBeNull();

        await forgetLocalFile(root, IN_UPLOAD, 'a1');
        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.toBeNull();
    });

    it('keeps them in the folder that never leaves the machine', async () => {
        await grant(IN_UPLOAD.itemPath);

        await expect(
            readFile(join(root, '.mandor', 'local-files.json'), 'utf8'),
        ).resolves.toContain('/home/me/tea.png');
    });

    it('follows a request and a folder that move', async () => {
        await grant('shop/files/upload', 'a1');
        await grant('shop/files-old/upload', 'a2');

        await moveLocalGrants(root, 'w1', 'shop/files', 'shop/sent/files');
        await moveLocalGrants(root, 'w1', 'shop/sent/files/upload', 'shop/upload');

        await expect(
            localFileSource(root, { workspaceId: 'w1', itemPath: 'shop/upload' }, 'a1'),
        ).resolves.not.toBeNull();
        await expect(
            localFileSource(root, { workspaceId: 'w1', itemPath: 'shop/files-old/upload' }, 'a2'),
        ).resolves.not.toBeNull();
    });

    it('moves none of an unsaved request or of another workspace', async () => {
        await grant(null, 'a1');
        await grant(IN_UPLOAD.itemPath, 'b1', 'w2');

        await moveLocalGrants(root, 'w1', 'shop/files', 'shop/sent');

        await expect(
            localFileSource(root, { workspaceId: 'w1', itemPath: null }, 'a1'),
        ).resolves.not.toBeNull();
        await expect(
            localFileSource(root, { ...IN_UPLOAD, workspaceId: 'w2' }, 'b1'),
        ).resolves.not.toBeNull();
    });

    it('gives the files of an unsaved request to where it is saved, those it names alone', async () => {
        await grant(null, 'a1');
        await grant(null, 'a2');

        await adoptDraftGrants(root, IN_UPLOAD, 'local:\n  id: a1\n');

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.not.toBeNull();
        await expect(localFileSource(root, IN_UPLOAD, 'a2')).resolves.toBeNull();
    });

    it('forgets those of a workspace that goes', async () => {
        await grant(IN_UPLOAD.itemPath);
        await grant(IN_UPLOAD.itemPath, 'b1', 'w2');

        await dropWorkspaceGrants(root, 'w1');

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.toBeNull();
        await expect(
            localFileSource(root, { ...IN_UPLOAD, workspaceId: 'w2' }, 'b1'),
        ).resolves.not.toBeNull();
    });

    it('writes nothing while there is nothing to change', async () => {
        await moveLocalGrants(root, 'w1', 'a', 'b');

        await expect(readFile(join(root, '.mandor', 'local-files.json'))).rejects.toThrow();
    });

    it('reads a list nobody can read as an empty one', async () => {
        await mkdir(join(root, '.mandor'));
        await writeFile(join(root, '.mandor', 'local-files.json'), '{ half', 'utf8');

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.toBeNull();

        await writeFile(join(root, '.mandor', 'local-files.json'), '{"not":"a list"}', 'utf8');

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).resolves.toBeNull();
    });

    it('does not read a failure of the disk as an empty list', async () => {
        await mkdir(join(root, '.mandor', 'local-files.json'), { recursive: true });

        await expect(localFileSource(root, IN_UPLOAD, 'a1')).rejects.toThrow();
    });
});
