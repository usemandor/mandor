import { describe, expect, it } from 'vitest';

import type { ModelBridge } from '../../src/named-model/model-bridge.js';
import { modelCreateRequestSchema } from '../../src/named-model/model-create.js';
import { modelDeleteRequestSchema } from '../../src/named-model/model-delete.js';
import {
    modelFolderCreateRequestSchema,
    modelFolderDeleteRequestSchema,
    modelFolderRenameRequestSchema,
} from '../../src/named-model/model-folder.js';
import { modelListRequestSchema, modelListResultSchema } from '../../src/named-model/model-list.js';
import { modelMoveRequestSchema } from '../../src/named-model/model-move.js';
import { modelReadRequestSchema, modelReadResultSchema } from '../../src/named-model/model-read.js';
import {
    modelRenameRequestSchema,
    modelRenameResultSchema,
} from '../../src/named-model/model-rename.js';
import { modelRevertRequestSchema } from '../../src/named-model/model-revert.js';
import {
    modelSchemasRequestSchema,
    modelSchemasResultSchema,
} from '../../src/named-model/model-schemas.js';
import { modelUsesRequestSchema, modelUsesResultSchema } from '../../src/named-model/model-uses.js';
import { modelWriteRequestSchema } from '../../src/named-model/model-write.js';
import { createFakeBridge } from '../../src/testing/fake-bridge.js';
import { treeMoveRequestSchema } from '../../src/tree/tree-move.js';

const WS = { workspaceId: 'ws' };
const ORDER = { ...WS, name: 'Order' };

describe('what a window may ask about a model', () => {
    it.each([
        ['create', modelCreateRequestSchema, ORDER],
        ['delete', modelDeleteRequestSchema, ORDER],
        ['read', modelReadRequestSchema, ORDER],
        ['revert', modelRevertRequestSchema, ORDER],
        ['write', modelWriteRequestSchema, ORDER],
        ['rename', modelRenameRequestSchema, { ...ORDER, to: 'Purchase' }],
    ])('takes %s by a name that names a file, and no path', (_call, schema, request) => {
        expect(schema.safeParse(request).success).toBe(true);
        expect(schema.safeParse({ ...request, name: '../secrets' }).success).toBe(false);
    });

    it('asks where several are used by names that name files, one at least', () => {
        const asked = (names: string[]) => modelUsesRequestSchema.safeParse({ ...WS, names });

        expect(asked(['Order', 'Line']).success).toBe(true);
        expect(asked(['Order', '../secrets']).success).toBe(false);
        expect(asked([]).success).toBe(false);
    });

    it('asks for one workspace to list them or give their schemas', () => {
        expect(modelListRequestSchema.safeParse({ workspaceId: '..' }).success).toBe(false);
        expect(modelSchemasRequestSchema.safeParse(WS).success).toBe(true);
    });

    it('files folders under ids, never under a path that climbs', () => {
        const made = { ...WS, parent: '', id: 'sales', name: 'Sales' };

        expect(modelFolderCreateRequestSchema.safeParse(made).success).toBe(true);
        expect(modelFolderRenameRequestSchema.safeParse({ ...WS, folder: '..' }).success).toBe(
            false,
        );
        expect(modelFolderDeleteRequestSchema.safeParse({ ...WS, folder: '' }).success).toBe(false);
    });

    it('moves a model by its file or a folder by its id, and nothing else', () => {
        const move = { ...WS, from: 'sales/Order.model.yaml', parent: '', before: null };
        const notes = { ...move, from: 'sales/notes.md' };

        expect(modelMoveRequestSchema.safeParse(move).success).toBe(true);
        expect(modelMoveRequestSchema.safeParse(notes).success).toBe(false);
    });

    it('builds the move of any tree from what names its leaves', () => {
        const leaf = modelMoveRequestSchema.shape.before;
        const moves = treeMoveRequestSchema({ leaf: leaf.unwrap(), error: 'no such path' });
        const refused = moves.safeParse({ ...WS, from: '../x', parent: '', before: null });

        expect(refused.error?.issues[0]?.message).toBe('no such path');
    });
});

describe('what a window hears back about models', () => {
    it('answers the double in the shape the window reads', async () => {
        const model: ModelBridge = createFakeBridge().model;

        expect(modelListResultSchema.parse(await model.list(WS)).ok).toBe(true);
        expect(modelReadResultSchema.parse(await model.read(ORDER)).ok).toBe(true);
        expect(modelSchemasResultSchema.parse(await model.schemas(WS)).ok).toBe(true);
        expect(modelUsesResultSchema.parse(await model.uses({ ...WS, names: ['Order'] })).ok).toBe(
            true,
        );
        expect(
            modelRenameResultSchema.parse(await model.rename({ ...ORDER, to: 'Purchase' })).ok,
        ).toBe(true);
    });
});
