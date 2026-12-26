import { describe, expect, it } from 'vitest';

import { wholeFile, type WorkspaceData } from '../../src/index.js';

describe('the one file of a workspace written whole', () => {
    it('takes its name from the workspace and carries it as the name of its document', () => {
        const data = { name: 'Mi Tienda' } as WorkspaceData;

        expect(wholeFile(data, '.yaml', { openapi: '3.1.0' })).toEqual([
            { path: 'mi-tienda.yaml', of: 'Mi Tienda', document: { openapi: '3.1.0' } },
        ]);
    });
});
