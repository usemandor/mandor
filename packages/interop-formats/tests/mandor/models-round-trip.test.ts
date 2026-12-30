import { documentYamlOf, fingerprintOf } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { parseMandorDocument } from '../../src/mandor/document/parse-mandor-document.js';
import { documentsOf } from '../../src/mandor/export/documents-of.js';
import { workspaceResourcesOf } from '../../src/mandor/import/workspace-resources.js';
import { SYNC_WORKSPACE } from './support/sample-workspace.js';

const ORDER = '{\n  // one line each\n  "items": { "$ref": "Line" }\n}';
const MODELS = [
    { name: 'Order', description: 'What is asked for', schema: ORDER, folder: ['Sales'] },
    { name: 'Line', schema: '{}' },
];

function textWith(models: typeof SYNC_WORKSPACE.models): string {
    return documentYamlOf(documentsOf({ ...SYNC_WORKSPACE, ...{ models } }, 'sync')[0]?.document);
}

describe('the models of a Mandor bundle', () => {
    it('leave with their schema as written, their folders and in their order', () => {
        expect(parseMandorDocument(textWith(MODELS), 'sync').models).toEqual(MODELS);
    });

    it('write no key for a workspace that has none', () => {
        expect(textWith([])).not.toContain('models');
    });

    it('come back as models, told by name, their folders no part of what they say', () => {
        const bundle = parseMandorDocument(textWith(MODELS), 'sync');
        const [order, line] = workspaceResourcesOf(bundle, 'Shop').filter(
            ({ place }) => place === 'model',
        );
        const said = { schema: ORDER, description: 'What is asked for' };

        expect(order).toEqual({
            place: 'model',
            itemKind: null,
            route: 'Order',
            name: 'Order',
            fields: { ...said, folder: ['Sales'] },
            origin: {
                kind: 'mandor',
                sourceId: 'Shop',
                key: 'Order',
                fingerprint: fingerprintOf(said),
            },
            degradations: [],
        });
        expect(line?.fields).toEqual({ schema: '{}' });
    });

    it('are refused under a name a model cannot take', () => {
        const text = textWith([{ name: 'a b', schema: '{}' }]);

        expect(() => parseMandorDocument(text, 'sync')).toThrow('models');
    });
});
