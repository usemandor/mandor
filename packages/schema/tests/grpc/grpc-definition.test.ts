import { describe, expect, it } from 'vitest';

import { workspaceBundleSchema } from '../../src/bundle/workspace-bundle-schema.js';
import { workspaceDocumentSchema } from '../../src/bundle/workspace-document-schema.js';
import {
    grpcDefinitionEntrySchema,
    grpcDefinitionFileSchema,
    grpcDefinitionSchema,
} from '../../src/grpc/grpc-definition.js';

const files = [{ path: 'shop/orders.proto', text: 'syntax = "proto3";' }];
const definition = { id: 'orders', name: 'Orders', files };

describe('a gRPC definition of a workspace', () => {
    it('keeps the texts of its files, and lists by name alone', () => {
        expect(grpcDefinitionSchema.parse(definition)).toEqual(definition);
        expect(grpcDefinitionFileSchema.parse({ name: 'Orders', files })).toEqual({
            name: 'Orders',
            files,
        });
        expect(grpcDefinitionEntrySchema.parse(definition)).toEqual({
            id: 'orders',
            name: 'Orders',
        });
    });

    it('needs at least one file', () => {
        expect(grpcDefinitionSchema.safeParse({ ...definition, files: [] }).success).toBe(false);
    });

    it.each(['/home/ada/a.proto', 'C:/work/a.proto', 'shop\\a.proto', '../a.proto', ''])(
        'refuses %o, which names a place on a disk',
        (path) => {
            const read = grpcDefinitionSchema.safeParse({
                ...definition,
                files: [{ path, text: '' }],
            });

            expect(read.success).toBe(false);
        },
    );

    it.each(['sync', 'async'])(
        'travels in a bundle and in a file of %s, one file per id',
        (app) => {
            const document = {
                mandor: 'workspace',
                formatVersion: 1,
                app,
                workspace: { name: 'Shop' },
                grpcDefinitions: [definition, { ...definition, id: 'Orders' }],
            };
            const bundle = workspaceBundleSchema.parse({
                ...document,
                grpcDefinitions: [definition],
            });

            expect(bundle.grpcDefinitions).toEqual([definition]);
            expect(workspaceDocumentSchema.safeParse(document).error?.issues[0]?.path).toEqual([
                'grpcDefinitions',
                1,
                'id',
            ]);
        },
    );
});
