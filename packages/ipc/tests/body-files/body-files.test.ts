import { describe, expect, it } from 'vitest';

import {
    bodyFilesCheckRequestSchema,
    bodyFilesCheckResultSchema,
} from '../../src/body-files/body-files-check.js';
import { bodyFilesForgetRequestSchema } from '../../src/body-files/body-files-forget.js';
import {
    bodyFilesPickRequestSchema,
    bodyFilesPickResultSchema,
} from '../../src/body-files/body-files-pick.js';

const PLACE = { workspaceId: 'payments', itemPath: 'shop/upload' };

/** The channels `body-files-area` serves, as they are read at both ends. */
describe('the channels of the files of a body', () => {
    it('asks for a file of a request, saved or not, for a field or a new one', () => {
        const input = { ...PLACE, itemPath: null, multiple: true };

        expect(bodyFilesPickRequestSchema.parse(input)).toEqual(input);
        expect(bodyFilesPickRequestSchema.parse({ ...input, id: 'a' })).toEqual({
            ...input,
            id: 'a',
        });
    });

    it('never lets an answer carry where a file of the machine is', () => {
        const file = { id: 'a', name: 'a.txt', path: '/home/x/a.txt' };
        const picked = { ok: true, value: { files: [file] } };
        const checked = { ok: true, value: { chosen: [file], absent: [] } };

        expect(bodyFilesPickResultSchema.safeParse(picked).success).toBe(false);
        expect(bodyFilesCheckResultSchema.safeParse(checked).success).toBe(false);
    });

    it('refuses a workspace that could climb out of the folder', () => {
        const up = { ...PLACE, workspaceId: '../x', id: 'a' };

        expect(bodyFilesForgetRequestSchema.safeParse(up).success).toBe(false);
    });

    it('asks which of the ids and paths are not here', () => {
        const input = { ...PLACE, ids: ['a'], paths: ['data/a.txt'] };

        expect(bodyFilesCheckRequestSchema.parse(input)).toEqual(input);
    });
});
