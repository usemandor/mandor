import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FileReadError } from '../../src/disk/file-read-error.js';
import { deleteGrpcDefinition } from '../../src/grpc-definition/delete-grpc-definition.js';
import { GrpcDefinitionMissingError } from '../../src/grpc-definition/grpc-definition-missing-error.js';
import { grpcDefinitionFile } from '../../src/grpc-definition/grpc-definition-path.js';
import { listGrpcDefinitions } from '../../src/grpc-definition/list-grpc-definitions.js';
import { readGrpcDefinition } from '../../src/grpc-definition/read-grpc-definition.js';
import { renameGrpcDefinition } from '../../src/grpc-definition/rename-grpc-definition.js';
import { writeGrpcDefinition } from '../../src/grpc-definition/write-grpc-definition.js';

const files = [
    { path: 'shop/orders.proto', text: 'syntax = "proto3";\nimport "shop/money.proto";\n' },
    { path: 'shop/money.proto', text: 'syntax = "proto3";\n' },
];

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-grpc-definitions-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

describe('the gRPC definitions of a workspace', () => {
    it('keeps the texts as written, in a file a person reads line by line', async () => {
        const entry = await writeGrpcDefinition(root, 'shop', { name: 'Orders', files });
        const text = await readFile(grpcDefinitionFile(root, 'shop', entry.id), 'utf8');

        expect(text).toContain('\n      import "shop/money.proto";\n');
        expect(await readGrpcDefinition(root, 'shop', entry.id)).toEqual({ ...entry, files });
    });

    it('replaces the files, keeping the name and what this version does not know', async () => {
        const { id } = await writeGrpcDefinition(root, 'shop', { name: 'Orders', files });
        const path = grpcDefinitionFile(root, 'shop', id);

        await writeFile(path, `# ours\nlater: kept\n${await readFile(path, 'utf8')}`);
        await writeGrpcDefinition(root, 'shop', { id, files: files.slice(1) });

        const text = await readFile(path, 'utf8');

        expect(text).toContain('# ours');
        expect(text).toContain('later: kept');
        expect(await readGrpcDefinition(root, 'shop', id)).toEqual({
            id,
            name: 'Orders',
            files: files.slice(1),
        });
    });

    it('lists by name, renames and deletes', async () => {
        const b = await writeGrpcDefinition(root, 'shop', { name: 'Beta', files });
        const a = await writeGrpcDefinition(root, 'shop', { name: 'Alpha', files });

        await renameGrpcDefinition(root, 'shop', b.id, 'Able');

        expect((await listGrpcDefinitions(root, 'shop')).definitions).toEqual([
            { id: b.id, name: 'Able' },
            a,
        ]);

        await deleteGrpcDefinition(root, 'shop', b.id);

        expect((await listGrpcDefinitions(root, 'shop')).definitions).toEqual([a]);
        await expect(readGrpcDefinition(root, 'shop', b.id)).rejects.toThrow(
            GrpcDefinitionMissingError,
        );
        await expect(deleteGrpcDefinition(root, 'shop', b.id)).rejects.toThrow(
            GrpcDefinitionMissingError,
        );
    });

    it('never writes over a file it cannot read, and warns about it', async () => {
        const { id } = await writeGrpcDefinition(root, 'shop', { name: 'Orders', files });

        await writeFile(grpcDefinitionFile(root, 'shop', id), 'name: [\n');

        await expect(writeGrpcDefinition(root, 'shop', { id, name: 'x', files })).rejects.toThrow(
            FileReadError,
        );
        expect((await listGrpcDefinitions(root, 'shop')).warnings).toHaveLength(1);
        await expect(readGrpcDefinition(root, 'shop', id)).rejects.toThrow(FileReadError);
    });

    it('does not call a definition gone when removing it fails for another reason', async () => {
        await mkdir(grpcDefinitionFile(root, 'shop', 'taken'), { recursive: true });

        await expect(deleteGrpcDefinition(root, 'shop', 'taken')).rejects.toMatchObject({
            code: 'ERR_FS_EISDIR',
        });
    });
});
