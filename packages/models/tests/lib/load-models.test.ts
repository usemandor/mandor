import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { describe, expect, it, vi } from 'vitest';

import { loadModels } from '../../src/lib/load-models.js';
import { modelNames } from '../../src/lib/model-nodes.js';
import { modelsStore } from '../../src/models-store.js';
import { modelNode, openWorkspace } from '../support/model-tree.js';

describe('the list of the models of a workspace (load-models)', () => {
    it('leaves out the shared responses, which are filed with them', async () => {
        const response = {
            kind: 'response' as const,
            path: 'NotFound.response.yaml',
            name: 'NotFound',
            title: 'NotFound',
            status: '404',
        };

        openWorkspace([]);
        vi.spyOn(bridge.model, 'list').mockResolvedValue(
            success([
                modelNode('Order'),
                response,
                { kind: 'folder', path: 'errors', title: 'errors', children: [response] },
            ]),
        );

        await loadModels('events');

        expect(modelNames(modelsStore.getState().nodes)).toEqual(['Order']);
    });
});
