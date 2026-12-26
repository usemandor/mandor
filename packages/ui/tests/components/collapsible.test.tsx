import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
    Button,
    Collapsible,
    CollapsibleBody,
    CollapsibleHeader,
    Dialog,
    DialogBody,
    HoverCard,
    HoverCardPanel,
    HoverCardTrigger,
    IconButton,
    Popover,
    PopoverPanel,
    PopoverTrigger,
    TooltipProvider,
} from '../../src/index.js';
import { byPart } from '../../src/testing/by-part.js';

describe('a foldable section', () => {
    /** A section of the sidebar folds; it never disappears, and its header keeps its actions. */
    it('folds a section without swallowing the actions of its header', () => {
        const onOpenChange = vi.fn();
        const onAdd = vi.fn();

        render(
            <Collapsible onOpenChange={onOpenChange} open>
                <CollapsibleHeader title="Conexiones">
                    <Button onClick={onAdd}>Nueva conexión</Button>
                </CollapsibleHeader>
                <CollapsibleBody>
                    <div>gateway</div>
                </CollapsibleBody>
            </Collapsible>,
        );

        const trigger = screen.getByRole('button', { name: 'Conexiones' });

        // The header reads as a heading in sentence case: a weight heavier than the rows, with the
        // same ink — the hierarchy is weight, never capitals or colour.
        expect(trigger).toHaveClass('text-xs', 'font-semibold', 'text-text-primary');
        expect(trigger).not.toHaveClass('uppercase');
        expect(byPart('collapsible-header')).toHaveClass('h-control');
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('gateway')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Nueva conexión' }));

        expect(onAdd).toHaveBeenCalledTimes(1);
        expect(onOpenChange).not.toHaveBeenCalled();

        fireEvent.click(trigger);

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    /** What the region holds is read in the region itself; the header says only its name. */
    it('reads its title and nothing after it', () => {
        render(
            <Collapsible onOpenChange={vi.fn()} open>
                <CollapsibleHeader title="Conexiones" />
            </Collapsible>,
        );

        const trigger = screen.getByRole('button', { name: 'Conexiones' });

        expect(trigger).toHaveTextContent(/^Conexiones$/);
        expect(byPart('collapsible-title').nextElementSibling).toBeNull();
    });

    it('hides the body of a folded section and keeps announcing its header', () => {
        render(
            <Collapsible onOpenChange={vi.fn()} open={false}>
                <CollapsibleHeader title="Documentos" />
                <CollapsibleBody>
                    <div>guía</div>
                </CollapsibleBody>
            </Collapsible>,
        );

        expect(screen.getByRole('button', { name: 'Documentos' })).toHaveAttribute(
            'aria-expanded',
            'false',
        );
        expect(screen.queryByText('guía')).toBeNull();
    });

    /** The header's buttons live in one box, flush against the end; a header with none draws no empty box. */
    it('gathers the actions of the header in one box, and draws no box without them', () => {
        const { container, rerender } = render(
            <Collapsible onOpenChange={vi.fn()} open>
                <CollapsibleHeader title="Documentos">
                    <Button>Nuevo</Button>
                </CollapsibleHeader>
            </Collapsible>,
        );

        expect(byPart('collapsible-actions', container)).toContainElement(
            screen.getByRole('button', { name: 'Nuevo' }),
        );

        rerender(
            <Collapsible onOpenChange={vi.fn()} open>
                <CollapsibleHeader title="Documentos" />
            </Collapsible>,
        );

        expect(byPart('collapsible-actions', container)).toBeEmptyDOMElement();
    });

    /** The header decides the box, the glyph and the ink of the buttons it holds, whatever they ask for. */
    it('puts an icon button of the header in the compact box, the small glyph and the quiet ink', () => {
        render(
            <TooltipProvider>
                <Collapsible onOpenChange={vi.fn()} open>
                    <CollapsibleHeader title="Documentos">
                        <IconButton icon="add" label="Nuevo documento" size="md" />
                    </CollapsibleHeader>
                </Collapsible>
                <IconButton icon="add" label="Fuera" size="md" />
            </TooltipProvider>,
        );

        const inside = screen.getByRole('button', { name: 'Nuevo documento' });
        const outside = screen.getByRole('button', { name: 'Fuera' });

        expect(inside).toHaveClass('size-control-xs', 'text-text-secondary');
        expect(byPart('icon', inside)).toHaveAttribute('width', '14');
        expect(outside).toHaveClass('size-control');
        expect(outside).not.toHaveClass('text-text-secondary');
        expect(byPart('icon', outside)).toHaveAttribute('width', '16');
    });

    /** A portal keeps the context of whoever opened it, and what floats is no part of the header. */
    it('leaves the box they ask for to the buttons of what the header opens', async () => {
        render(
            <TooltipProvider>
                <Collapsible onOpenChange={vi.fn()} open>
                    <CollapsibleHeader title="Documentos">
                        <Dialog closeLabel="Cerrar" onOpenChange={vi.fn()} open title="Importar">
                            <DialogBody>
                                <IconButton icon="add" label="Del diálogo" size="md" />
                            </DialogBody>
                        </Dialog>
                        <Popover open>
                            <PopoverTrigger>
                                <button type="button">Avisos</button>
                            </PopoverTrigger>
                            <PopoverPanel autofocus={false} label="Avisos">
                                <IconButton icon="add" label="Del panel" size="md" />
                            </PopoverPanel>
                        </Popover>
                        <HoverCard>
                            <HoverCardTrigger>
                                <button type="button">Detalle</button>
                            </HoverCardTrigger>
                            <HoverCardPanel>
                                <IconButton icon="add" label="Del detalle" size="md" />
                            </HoverCardPanel>
                        </HoverCard>
                    </CollapsibleHeader>
                </Collapsible>
            </TooltipProvider>,
        );

        fireEvent.focus(screen.getByText('Detalle'));
        await screen.findByLabelText('Del detalle');

        for (const label of ['Cerrar', 'Del diálogo', 'Del panel', 'Del detalle']) {
            expect(screen.getByLabelText(label), label).toHaveClass('size-control');
        }
    });
});
