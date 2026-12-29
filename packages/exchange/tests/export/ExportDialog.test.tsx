import { byPart } from '@mandor/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ExportDialog } from '../../src/export/components/dialog/ExportDialog.js';
import type { ExportChoices } from '../../src/export/components/dialog/ExportFormatMenu.js';
import type { ExportFlow } from '../../src/export/hooks/useExportFlow.js';

import { AppProviders } from '../support/providers.js';

function flowOf(overrides: Partial<ExportFlow> = {}): ExportFlow {
    return {
        choose: vi.fn(),
        chosen: new Set(['place']),
        close: vi.fn(),
        format: 'asyncapi',
        leave: vi.fn(),
        load: vi.fn(),
        missing: [],
        reading: false,
        resolve: false,
        save: vi.fn(),
        setFormat: vi.fn(),
        setResolve: vi.fn(),
        top: {
            children: [{ children: [], icon: null, id: 'place', label: 'registrarPedido' }],
            icon: 'collection',
            id: 'orders',
            label: 'Pedidos',
        },
        writing: false,
        ...overrides,
    };
}

const ASYNCAPI = { id: 'asyncapi', label: 'AsyncAPI' };
const OPENAPI = { id: 'openapi', label: 'OpenAPI' };

function renderDialog(flow: ExportFlow, formats: ExportChoices = [ASYNCAPI]): void {
    render(<ExportDialog flow={flow} formats={formats} />, {
        wrapper: AppProviders,
    });
}

describe('the export dialog', () => {
    it('shows what would leave under its name, with the focus on the one button', () => {
        const flow = flowOf();

        renderDialog(flow);

        expect(screen.getByRole('dialog', { name: 'Export' })).toBeVisible();
        expect(screen.getByRole('treeitem', { name: 'Pedidos' })).toBeVisible();
        expect(screen.getByRole('treeitem', { name: 'registrarPedido' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Export' })).toHaveFocus();
        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Export' }));

        expect(flow.save).toHaveBeenCalledTimes(1);
    });

    it('warns of each model that does not exist, by the names of what calls it, and lets go on', () => {
        const callers = [
            { path: ['Orders', 'old', 'create'] },
            { path: ['Alfa'], model: true as const },
        ];
        const missing = ['Zeta', 'Yota', 'Xi', 'Pi'].map((name) => ({ name, callers }));

        renderDialog(flowOf({ missing }), [OPENAPI]);

        const warning = byPart('export-missing-models');

        expect(warning).toHaveTextContent(
            'No model is named Zeta, which create, the model Alfa calls.',
        );
        expect(warning).toHaveTextContent('Other missing models: 1.');
        expect(warning).toHaveTextContent('The file is still written, pointing at nothing there.');
        expect(warning).not.toHaveTextContent('Orders');
        expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
    });

    it('leaves the variables as written until its switch asks for their values', () => {
        const flow = flowOf();

        renderDialog(flow);

        const choice = screen.getByRole('switch', { name: 'Resolve variables' });

        expect(choice).not.toBeChecked();
        expect(choice).toHaveAccessibleDescription(/Secrets/);

        fireEvent.click(choice);

        expect(flow.setResolve).toHaveBeenCalledWith(true);
    });

    it('takes a press on the button while the workspace is still being read', () => {
        const flow = flowOf({ chosen: new Set(), reading: true });

        renderDialog(flow);
        fireEvent.click(screen.getByRole('button', { name: 'Export' }));

        expect(screen.getByText('Reading…')).toBeInTheDocument();
        expect(flow.save).toHaveBeenCalledTimes(1);
    });

    it('never turns the button off, with nothing marked either', () => {
        renderDialog(flowOf({ chosen: new Set() }));

        expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
    });

    it('waits on its button while the write is going', () => {
        renderDialog(flowOf({ writing: true }));

        expect(screen.getByRole('button', { name: 'Export' })).toHaveAttribute('aria-busy', 'true');
    });

    it('closes through the flow from its cross', () => {
        const flow = flowOf();

        renderDialog(flow);
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(flow.close).toHaveBeenCalledTimes(1);
    });

    it('clears the filter with Escape before it closes anything', () => {
        const flow = flowOf();
        const field = () => screen.getByRole('searchbox', { name: 'Filter' });

        renderDialog(flow);
        act(() => {
            field().focus();
        });
        field().textContent = 'zzz';
        fireEvent.input(field());

        expect(screen.getByText('Nothing by that name')).toBeVisible();

        fireEvent.keyDown(field(), { key: 'Escape' });

        expect(field()).toHaveTextContent('');
        expect(screen.getByRole('treeitem', { name: 'registrarPedido' })).toBeVisible();
        expect(flow.close).not.toHaveBeenCalled();
    });

    it('offers no format to pick when the app writes a single one', () => {
        renderDialog(flowOf());

        expect(screen.queryByRole('button', { name: /^Format:/u })).toBeNull();
    });

    it('names the format the flow is on, beside the filter', () => {
        renderDialog(flowOf({ format: 'openapi' }), [ASYNCAPI, OPENAPI]);

        expect(screen.getByRole('button', { name: 'Format: OpenAPI' })).toBeVisible();
    });

    it('asks the flow for the other format when the user picks it', async () => {
        const flow = flowOf();

        renderDialog(flow, [ASYNCAPI, OPENAPI]);

        fireEvent.pointerDown(screen.getByRole('button', { name: 'Format: AsyncAPI' }), {
            button: 0,
            ctrlKey: false,
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'OpenAPI' }));

        expect(flow.setFormat).toHaveBeenCalledWith('openapi');
    });
});
