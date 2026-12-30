import { modelFingerprint } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { selfRenaming } from '../../src/named-model/renamed-text.js';

const PATH = 'workspaces/w/models/Node.model.yaml';

const TREE = `# a list
schema: |-
  {"type": "object", "properties": {"next": {"$ref": "Node"}, "note": {"const": "Node"}}}
`;

/** The file an import wrote for a model that calls itself, claimed by what it holds. */
function imported(name: string, claimed = name): string {
    const schemaOf = (called: string) => `{"properties":{"next":{"$ref":"${called}"}}}`;
    const fingerprint = modelFingerprint({ schema: schemaOf(claimed) });

    return `schema: '${schemaOf(name)}'\norigin:\n  kind: openapi\n  sourceId: shop\n  key: Node\n  fingerprint: ${fingerprint}\n`;
}

describe('the text of a model that calls itself, once renamed', () => {
    it('calls itself by its new name and keeps the rest as written, for every name asked', () => {
        const renaming = selfRenaming({ path: PATH, text: TREE }, 'Node');

        for (const name of ['Link', 'Branch']) {
            expect(renaming?.(name)).toBe(TREE.replace('{"$ref": "Node"}', `{"$ref": "${name}"}`));
        }
    });

    it('carries the claim of the import that wrote it, for every name asked', () => {
        const renaming = selfRenaming({ path: PATH, text: imported('Node') }, 'Node');

        for (const name of ['Link', 'Branch']) {
            expect(renaming?.(name)).toBe(imported(name));
        }
    });

    it('leaves the claim of one a person edited as it was', () => {
        const edited = selfRenaming({ path: PATH, text: imported('Node', 'Older') }, 'Node');

        expect(edited?.('Link')).toBe(imported('Link', 'Older'));
    });

    it('is none for a model that does not call itself, or for a file nobody can read', () => {
        expect(selfRenaming({ path: PATH, text: TREE }, 'Other')).toBeUndefined();
        expect(selfRenaming({ path: PATH, text: 'schema: [unclosed' }, 'Node')).toBeUndefined();
    });
});
