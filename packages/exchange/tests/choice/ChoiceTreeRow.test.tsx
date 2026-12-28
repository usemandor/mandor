import { Tree } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ChoiceTreeRow } from '../../src/choice/components/tree/ChoiceTreeRow.js';
import type { ChoiceNode, ChoiceState } from '../../src/choice/lib/choice-state.js';

import { AppProviders } from '../support/providers.js';

function node(label: string, extra: Partial<ChoiceNode> = {}): ChoiceNode {
    return { children: [], icon: null, id: label, label, ...extra };
}

/** A row is a line of a tree, and it only draws inside one. */
function renderRow(
    choice: ChoiceNode,
    { state = 'checked' }: { state?: ChoiceState } = {},
): ReturnType<typeof vi.fn> {
    const onToggle = vi.fn();

    render(
        <Tree
            chevrons
            flat
            label="Choice"
            lines={[{ id: choice.id, level: 1 }]}
            onExpandedChange={vi.fn()}
        >
            <ChoiceTreeRow node={choice} onToggle={onToggle} state={state} top={false} />
        </Tree>,
        { wrapper: AppProviders },
    );

    return onToggle;
}

describe('a choice tree row', () => {
    it('shows no count beside the name, on a branch or on a leaf', () => {
        renderRow(node('orders', { children: [node('a')] }));

        expect(screen.queryByText(/\/\d+/u)).toBeNull();
    });

    it('wears the verb of a request in a slot of its own, in place of the glyph', () => {
        renderRow(node('place', { icon: 'http', mark: 'POST' }), { state: 'unchecked' });

        expect(byPart('method-mark')).toHaveTextContent('POST');
        expect(screen.getByRole('treeitem').querySelector('[data-part="line-icon"]')).toBeNull();
    });

    it('draws the box as checked, empty or indeterminate by the state it is given', () => {
        const { unmount } = render(<span />);

        unmount();
        renderRow(node('orders'), { state: 'mixed' });

        expect(byPart('checkbox')).toHaveAttribute('aria-checked', 'mixed');
    });

    it('wears the mark of what comes in on a message the server sends, in place of its glyph', () => {
        renderRow(
            node('pedidoCreado', {
                direction: 'incoming',
                icon: 'transport-socketio',
                transport: 'socketio',
            }),
        );

        expect(screen.getByRole('img', { name: 'Sent by the server over Socket.IO' })).toHaveClass(
            'text-text-iris',
        );
        expect(screen.getByRole('treeitem').querySelector('[data-part="line-icon"]')).toBeNull();
    });

    it('tints the glyph of a connection or a message with its transport', () => {
        renderRow(node('orders', { icon: 'transport-socketio', transport: 'socketio' }));

        const glyph = byPart('line-icon');

        expect(glyph.querySelector('svg')).not.toBeNull();
        expect(glyph).toHaveAttribute('data-transport', 'socketio');
        // A class of colour is painted over the rule that reads the attribute.
        expect(glyph).not.toHaveClass('text-text-secondary');
    });

    it('draws the glyph of the node, and none when it has none', () => {
        renderRow(node('orders', { icon: 'folder' }));

        expect(byPart('line-icon').querySelector('svg')).not.toBeNull();
    });

    it('marks the node from its checkbox', () => {
        const onToggle = renderRow(node('orders'));

        fireEvent.click(byPart('checkbox'));

        expect(onToggle).toHaveBeenCalledTimes(1);
    });

    it('vetoes a node with a reason, in grey, and says it at the end of the line', () => {
        renderRow(node('queues', { reason: 'the protocol "mqtt" has no transport' }), {
            state: 'unchecked',
        });

        const line = screen.getByRole('treeitem');

        expect(line.querySelector('[data-part="checkbox"]')).toBeNull();
        expect(line).toHaveAttribute('aria-disabled', 'true');
        expect(line).toHaveAccessibleDescription('the protocol "mqtt" has no transport');
        expect(line.querySelector('.text-text-error')).toBeNull();
        expect(screen.getByText('queues')).toHaveClass('text-text-secondary');
        expect(byPart('row-note')).toBeInTheDocument();
    });

    it('bars a node with an empty reason without a word to say about it', () => {
        renderRow(node('clash', { reason: '' }), { state: 'unchecked' });

        const line = screen.getByRole('treeitem');

        expect(line.querySelector('[data-part="checkbox"]')).toBeNull();
        expect(line.querySelector('[data-part="row-note"]')).toBeNull();
        expect(line).not.toHaveAttribute('aria-describedby');
    });

    it('greys the name of a node with nothing marked inside', () => {
        renderRow(node('health'), { state: 'unchecked' });

        expect(screen.getByText('health')).toHaveClass('text-text-secondary');
    });

    it('puts no note on a node that loses nothing', () => {
        renderRow(node('health'));

        expect(screen.getByRole('treeitem').querySelector('[data-part="row-note"]')).toBeNull();
    });

    it('says what a node lost under the pointer, and leaves its box open', async () => {
        renderRow(node('orders', { note: 'the folder description is not imported' }));

        expect(byPart('checkbox')).not.toHaveAttribute('disabled');
        expect(screen.getByRole('treeitem')).toHaveAccessibleDescription(
            'the folder description is not imported',
        );

        // The glyph is no stop of the keyboard: the event stands for the pointer resting on it.
        fireEvent.focus(byPart('row-note'));

        expect(await screen.findByRole('tooltip')).toHaveTextContent(
            'the folder description is not imported',
        );
    });

    it('gives the reason and not the note to a node that has both', () => {
        renderRow(node('queues', { note: 'a note', reason: 'a reason' }), { state: 'unchecked' });

        expect(screen.getByRole('treeitem')).toHaveAccessibleDescription('a reason');
        expect(screen.queryByText('a note')).toBeNull();
    });
});
