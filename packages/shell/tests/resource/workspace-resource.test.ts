import { describe, expect, it } from 'vitest';

import { workspaceResource } from '../../src/resource/workspace-resource.js';

const MODELS = workspaceResource('model');
const DOCS = workspaceResource('doc');

describe('the resources of one kind of file of a workspace', () => {
    it('writes a resource that reads back its workspace and path', () => {
        const resource = MODELS.of('Local APIs', 'events', 'Order');

        expect(MODELS.pathOf(resource)).toBe('Order');
        expect(MODELS.workspaceOf(resource)).toBe('events');
    });

    it('reads nothing off a resource of another kind', () => {
        const resource = DOCS.of('Local APIs', 'events', 'guide.md');

        expect(MODELS.pathOf(resource)).toBe('');
        expect(MODELS.workspaceOf(resource)).toBe('');
    });
});
