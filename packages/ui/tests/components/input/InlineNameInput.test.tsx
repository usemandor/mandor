import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InlineNameInput } from '../../../src/components/input/InlineNameInput.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';

describe('the inline name in place of a row name', () => {
    it('melts into the row: no border, no height, one solid surface of its own', () => {
        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={vi.fn()}
                onCommit={vi.fn()}
            />,
        );

        const line = screen.getByRole('textbox', { name: 'Nombre' });

        // It draws its grey line, and the focus leaves that line as it is.
        expect(line).toHaveClass('border', 'border-border-strong');
        expect(line).not.toHaveClass('rounded-md');
        expect(line).not.toHaveClass('h-control-xs');
        expect(line).not.toHaveAttribute('data-focus-frame');
        // White on any ground: the name being written stands out of the row it renames.
        expect(line).toHaveClass('bg-surface-card');
        expect(line).not.toHaveClass('bg-transparent');
    });

    it('keeps a long name on one line, like the name it replaces', () => {
        render(
            <InlineNameInput
                label="Nombre"
                value="Iniciar sesión (token de gestión)"
                onCancel={vi.fn()}
                onCommit={vi.fn()}
            />,
        );

        expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveClass(
            'whitespace-nowrap',
            'overflow-hidden',
        );
    });

    it('paints a draft the row rejects until the line changes', () => {
        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={vi.fn()}
                onCommit={vi.fn(() => false)}
            />,
        );

        const line = screen.getByRole('textbox', { name: 'Nombre' });

        fireEvent.keyDown(line, { key: 'Enter' });

        expect(line).toHaveAttribute('aria-invalid', 'true');
        expect(line).toHaveClass('underline');
        expect(line).toHaveClass('decoration-wavy');

        fireEvent.input(line);

        expect(line).toHaveAttribute('aria-invalid', 'false');
        expect(line).not.toHaveClass('underline');
    });

    it('commits the name it holds when the focus leaves', () => {
        const onCancel = vi.fn();
        const onCommit = vi.fn(() => true);

        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={onCancel}
                onCommit={onCommit}
            />,
        );
        fireEvent.blur(screen.getByRole('textbox', { name: 'Nombre' }));

        expect(onCommit).toHaveBeenCalledWith('gateway');
        expect(onCancel).not.toHaveBeenCalled();
    });

    it('takes nothing on leaving when the caller says what leaving means', () => {
        const onCommit = vi.fn(() => true);
        const onLeave = vi.fn();

        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={vi.fn()}
                onCommit={onCommit}
                onLeave={onLeave}
            />,
        );
        fireEvent.blur(screen.getByRole('textbox', { name: 'Nombre' }));

        expect(onLeave).toHaveBeenCalledOnce();
        expect(onCommit).not.toHaveBeenCalled();
    });

    /** A field nobody filled, or filled with a name the row refuses, does not stay behind. */
    it('lets go when the focus leaves it empty or refused', () => {
        const onCancel = vi.fn();
        const onCommit = vi.fn(() => false);
        const view = render(
            <InlineNameInput label="Nombre" value="" onCancel={onCancel} onCommit={onCommit} />,
        );

        fireEvent.blur(screen.getByRole('textbox', { name: 'Nombre' }));

        expect(onCommit).not.toHaveBeenCalled();
        expect(onCancel).toHaveBeenCalledTimes(1);

        view.unmount();
        render(
            <InlineNameInput label="Otro" value="taken" onCancel={onCancel} onCommit={onCommit} />,
        );
        fireEvent.blur(screen.getByRole('textbox', { name: 'Otro' }));

        expect(onCommit).toHaveBeenCalledWith('taken');
        expect(onCancel).toHaveBeenCalledTimes(2);
    });

    /** Escape is a word of its own: the row may read it as taking back what it just made. */
    it('hands Escape to the row apart from a focus that leaves', () => {
        const onCancel = vi.fn();
        const onEscape = vi.fn();

        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={onCancel}
                onCommit={vi.fn(() => true)}
                onEscape={onEscape}
            />,
        );
        fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nombre' }), { key: 'Escape' });

        expect(onEscape).toHaveBeenCalledOnce();
        expect(onCancel).not.toHaveBeenCalled();
    });

    it('lets go on Escape when the row has nothing else to say about it', () => {
        const onCancel = vi.fn();

        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={onCancel}
                onCommit={vi.fn(() => true)}
            />,
        );
        fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nombre' }), { key: 'Escape' });

        expect(onCancel).toHaveBeenCalledOnce();
    });

    /** The Enter that picks a candidate of an input method is still writing the name. */
    it('leaves alone the Enter and the Escape of an open composition', () => {
        const onCancel = vi.fn();
        const onCommit = vi.fn(() => true);

        render(
            <InlineNameInput
                label="Nombre"
                value="gateway"
                onCancel={onCancel}
                onCommit={onCommit}
            />,
        );

        const line = screen.getByRole('textbox', { name: 'Nombre' });

        fireEvent.keyDown(line, { isComposing: true, key: 'Enter' });
        fireEvent.keyDown(line, { isComposing: true, key: 'Escape' });

        expect(onCommit).not.toHaveBeenCalled();
        expect(onCancel).not.toHaveBeenCalled();
    });

    it('says why a draft cannot be taken, and keeps the field open', () => {
        const commit = vi.fn(() => true);

        render(
            <TooltipProvider>
                <InlineNameInput
                    label="Nombre"
                    value="Pedido"
                    onCancel={vi.fn()}
                    onCommit={commit}
                    refusal={(draft) => (draft === 'Pedido' ? 'Ya existe' : undefined)}
                />
            </TooltipProvider>,
        );

        const line = screen.getByRole('textbox', { name: 'Nombre' });

        fireEvent.keyDown(line, { key: 'Enter' });

        expect(screen.getByRole('tooltip')).toHaveTextContent('Ya existe');
        expect(line).toHaveAttribute('aria-invalid', 'true');
        expect(commit).not.toHaveBeenCalled();
    });
});
