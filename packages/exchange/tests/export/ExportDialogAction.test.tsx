import type { OutlineNode } from '@mandor/interop-core';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportDialogAction } from '../../src/export/components/dialog/ExportDialogAction.js';
import type { ExportChoices } from '../../src/export/components/dialog/ExportFormatMenu.js';
import { requestExport } from '../../src/export/lib/export-request.js';

import { AppProviders } from '../support/providers.js';

const NODES: OutlineNode[] = [
    {
        children: [
            { children: [], id: 'collection/0/item/0', kind: 'message', label: 'registrarPedido' },
        ],
        id: 'collection/0',
        kind: 'collection',
        label: 'Pedidos',
    },
];

beforeEach(() => {
    shellStore.getState().setActiveWorkspace('personal');
});

const FORMATS: ExportChoices = [{ id: 'asyncapi', label: 'AsyncAPI' }];

describe('the export action', () => {
    it('opens on the workspace when its line rings, with the outline asked for', async () => {
        vi.spyOn(bridge.export, 'outline').mockResolvedValue(
            success({ name: 'Pasarela', nodes: NODES }),
        );

        render(<ExportDialogAction formats={FORMATS} scope="workspace" />, {
            wrapper: AppProviders,
        });

        expect(screen.queryByRole('button')).toBeNull();

        act(() => {
            requestExport({ scope: 'workspace' });
        });

        await waitFor(() => {
            expect(screen.getByRole('treeitem', { name: 'Pasarela' })).toBeVisible();
        });
        // A workspace opens with every branch folded.
        expect(screen.getByRole('treeitem', { name: 'Pedidos' })).toBeVisible();
        expect(screen.queryByRole('treeitem', { name: 'registrarPedido' })).toBeNull();
        expect(bridge.export.outline).toHaveBeenCalledWith({
            workspaceId: 'personal',
            format: 'asyncapi',
            scope: 'workspace',
        });
    });

    it('opens on one collection when the line of its menu rings, and not for the workspace', async () => {
        vi.spyOn(bridge.export, 'outline').mockResolvedValue(
            success({ name: 'Orders API', nodes: NODES }),
        );

        render(<ExportDialogAction formats={FORMATS} scope="collection" />, {
            wrapper: AppProviders,
        });

        act(() => {
            requestExport({ scope: 'workspace' });
        });

        expect(screen.queryByRole('dialog')).toBeNull();

        act(() => {
            requestExport({ scope: 'collection', collection: 'pedidos' });
        });

        await waitFor(() => {
            expect(screen.getByRole('treeitem', { name: 'Pedidos' })).toBeVisible();
        });
        expect(screen.getByRole('treeitem', { name: 'registrarPedido' })).toBeVisible();
        expect(bridge.export.outline).toHaveBeenLastCalledWith({
            workspaceId: 'personal',
            format: 'asyncapi',
            scope: 'collection',
            collection: 'pedidos',
        });
    });
});
