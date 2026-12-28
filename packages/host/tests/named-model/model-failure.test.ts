import { FileReadError, ModelMissingError, ModelRenameError } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { modelFailure } from '../../src/named-model/model-failure.js';

function errno(code: string): Error {
    const message = `${code}: open '/home/someone/repo/file'`;

    return Object.assign(new Error(message), { code, syscall: 'open' });
}

describe('what the window is told when a model cannot be worked on', () => {
    it('is a code of the contract, and never a path', () => {
        const stopped = { file: '/home/someone/a.yaml', reason: errno('EACCES'), left: [] };
        const told = [
            new ModelMissingError('/home/someone/a.yaml', 'Order'),
            new ModelRenameError(stopped),
            new FileReadError({ path: '/home/someone/a.yaml', message: 'bad' }),
            errno('EACCES'),
            errno('ENOSPC'),
            errno('ENOENT'),
            errno('EIO'),
        ].map(modelFailure);

        expect(told.map((each) => each.error.code)).toEqual([
            'not-found',
            'fs-write',
            'fs-read',
            'fs-permission',
            'fs-full',
            'not-found',
            'fs-write',
        ]);
        expect(JSON.stringify(told)).not.toContain('/home/');
    });
});
