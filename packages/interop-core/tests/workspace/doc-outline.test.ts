// The docs of the outline, grouped in their folders: `doc-outline` and the loss a format says.
import { describe, expect, it } from 'vitest';

import type { OutlineNode } from '../../src/workspace/outline-node.js';
import type { WorkspaceData, WorkspaceDoc } from '../../src/workspace/workspace-data.js';
import { outlineNodeSchema, workspaceOutline } from '../../src/workspace/workspace-outline.js';

function doc(title: string, folder?: string[]): WorkspaceDoc {
    return { name: `${title}.md`, title, text: '', body: '', ...(folder ? { folder } : {}) };
}

const DATA: WorkspaceData = {
    name: 'Shop',
    connections: [],
    environments: [],
    globals: [],
    collections: [],
    docs: [doc('Start'), doc('Paying', ['Guides', 'Money']), doc('Auth', ['Guides']), doc('About')],
};

function shape(nodes: readonly OutlineNode[]): unknown[] {
    return nodes.map((node) =>
        node.kind === 'docFolder' ? [node.label, shape(node.children)] : node.label,
    );
}

function idsOf(nodes: readonly OutlineNode[]): string[] {
    return nodes.flatMap((node) => [node.id, ...idsOf(node.children)]);
}

describe('the docs the export offers', () => {
    it('hangs them from their folders, in the order they are read', () => {
        const nodes = workspaceOutline(DATA, {});

        expect(shape(nodes)).toEqual([
            'Start',
            ['Guides', [['Money', ['Paying']], 'Auth']],
            'About',
        ]);
        expect(new Set(idsOf(nodes)).size).toBe(idsOf(nodes).length);
        expect(nodes.map((node) => outlineNodeSchema.parse(node))).toEqual(nodes);
    });

    it('keeps the id a doc is chosen by wherever it hangs', () => {
        expect(idsOf(workspaceOutline(DATA, {}))).toContain('doc/Paying.md');
    });

    it('says a folder does not leave in a format that writes its docs as sections', () => {
        const [, guides] = workspaceOutline(
            DATA,
            {},
            { collection: {}, folder: {}, docs: 'docInDescription' },
        );

        expect(guides?.unkept).toEqual(['docFoldersDropped']);
        expect(workspaceOutline(DATA, {})[1]?.unkept).toBeUndefined();
    });
});
