import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ProtoFilesRefusedError } from '../../../../src/main/grpc/proto-files-refused-error.js';
import { readProtoFiles } from '../../../../src/main/grpc/read-proto-files.js';

const LIMIT = 10_000;

let folder: string;

async function put(path: string, text: string): Promise<string> {
    const file = join(folder, path);

    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, text);

    return file;
}

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-protos-'));
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

describe('the .proto files of a definition', () => {
    it('names each file of a folder by its place under it, and reads nothing else', async () => {
        await put('api/echo.proto', 'syntax = "proto3";');
        await put('types.proto', 'syntax = "proto3";');
        await put('README.md', 'no');
        await put('node_modules/google/skipped.proto', 'no');
        await put('.cache/skipped.proto', 'no');

        const files = await readProtoFiles([folder], 'folder', LIMIT);

        expect(files.map((file) => file.path)).toEqual(['api/echo.proto', 'types.proto']);
    });

    it('names a chosen file by the tail an import writes, so the import finds it', async () => {
        const service = await put('demo/v1/service.proto', 'import "demo/v1/types.proto";');
        const types = await put('demo/v1/types.proto', 'syntax = "proto3";');

        const files = await readProtoFiles([service, types], 'files', LIMIT);

        expect(files.map((file) => file.path)).toEqual(['service.proto', 'demo/v1/types.proto']);
    });

    it('names a file of a folder picked below the import root by what is imported', async () => {
        await put('shop/v1/service.proto', 'import public "shop/v1/types.proto";');
        await put('shop/v1/types.proto', 'syntax = "proto3";');

        const files = await readProtoFiles([join(folder, 'shop')], 'folder', LIMIT);

        expect(files.map((file) => file.path)).toEqual(['v1/service.proto', 'shop/v1/types.proto']);
    });

    it('never keeps where a file was on this machine', async () => {
        const file = await put('deep/er/echo.proto', 'syntax = "proto3";');

        const [kept] = await readProtoFiles([file], 'files', LIMIT);

        expect(kept?.path).toBe('echo.proto');
    });

    it('refuses a choice with no .proto in it', async () => {
        const other = await put('notes.txt', 'no');

        await expect(readProtoFiles([other], 'files', LIMIT)).rejects.toMatchObject({
            code: 'grpc-no-proto',
        });
        await expect(readProtoFiles([folder], 'folder', LIMIT)).rejects.toBeInstanceOf(
            ProtoFilesRefusedError,
        );
    });

    it('refuses files over the limit before reading them', async () => {
        const file = await put('big.proto', 'x'.repeat(LIMIT + 1));

        await expect(readProtoFiles([file], 'files', LIMIT)).rejects.toMatchObject({
            code: 'grpc-definition-too-large',
        });
    });
});
