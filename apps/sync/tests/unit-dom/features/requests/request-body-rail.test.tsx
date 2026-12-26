import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider, type CodeEditorHandle } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RequestBodyRail } from '../../../../src/renderer/features/requests/components/body/RequestBodyRail.js';
import type { RequestBodyType } from '@mandor/schema';

afterEach(cleanup);

function draw(
    type: RequestBodyType,
    props: {
        off?: string;
        onGenerate?: () => void;
        onTypeChange?: (type: RequestBodyType) => void;
        text?: string;
    } = {},
) {
    const editor = createRef<CodeEditorHandle>();
    const { off, onGenerate, onTypeChange = () => undefined, text = '{}' } = props;
    const generation = onGenerate === undefined ? undefined : { off, run: onGenerate };

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <RequestBodyRail
                    editor={editor}
                    generation={generation}
                    onTypeChange={onTypeChange}
                    text={text}
                    type={type}
                />
            </TooltipProvider>
        </MessagesProvider>,
    );

    return editor;
}

function names(): (string | null)[] {
    return screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
}

describe('the rail of the body of a request', () => {
    it('lists the kinds by family in one palette: text, form and the rest', async () => {
        draw('json');
        fireEvent.keyDown(screen.getByRole('button', { name: 'Body type' }), { key: 'Enter' });

        const menu = await screen.findByRole('menu');

        expect(
            [...menu.querySelectorAll('[data-part="editor-rail-palette-group"]')].map((group) =>
                group.getAttribute('aria-label'),
            ),
        ).toEqual(['Text', 'Form', 'Other']);
        expect(within(menu).getByRole('menuitemradio', { name: 'JSON' })).toBeChecked();
        expect(within(menu).queryByRole('menuitemradio', { name: 'GraphQL' })).toBeNull();
    });

    it('answers with the kind picked, and with nothing for a word that names none', async () => {
        const onTypeChange = vi.fn();

        draw('json', { onTypeChange });
        fireEvent.keyDown(screen.getByRole('button', { name: 'Body type' }), { key: 'Enter' });
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'XML' }));

        expect(onTypeChange).toHaveBeenCalledExactlyOnceWith('xml');
    });

    it('lays a text out and offers no generation until there is a schema to generate from', () => {
        draw('json');

        expect(names()).toEqual(['Body type', 'Format']);
    });

    it('adds the generation to the buttons of a text when it has one', () => {
        const onGenerate = vi.fn();

        draw('json', { onGenerate });
        fireEvent.click(screen.getByRole('button', { name: 'Generate from the schema' }));

        expect(names()).toEqual(['Body type', 'Format', 'Generate from the schema']);
        expect(onGenerate).toHaveBeenCalledOnce();
    });

    it('has nothing to lay out in plain text, and only the generation and its line remain', () => {
        draw('text', { onGenerate: () => undefined });

        expect(names()).toEqual(['Body type', 'Generate from the schema']);
        expect(
            screen.getByRole('toolbar').querySelector('[data-part="editor-rail-rule"]'),
        ).not.toBeNull();
    });

    it.each(['form', 'urlencoded', 'binary'] as const)(
        'ends at the kind for a %s body: no text, no line, no buttons for it',
        (type) => {
            draw(type, { onGenerate: () => undefined });

            expect(names()).toEqual(['Body type']);
            expect(
                screen.getByRole('toolbar').querySelector('[data-part="editor-rail-rule"]'),
            ).toBeNull();
        },
    );

    it('keeps its buttons in place and off while they have nothing to act on', () => {
        const onGenerate = vi.fn();

        draw('json', { off: 'Write a schema first', onGenerate, text: ' \n' });

        const [, format, generate] = screen.getAllByRole('button');

        fireEvent.click(screen.getByRole('button', { name: 'Generate from the schema' }));

        expect(format).toHaveAttribute('aria-disabled', 'true');
        expect(generate).toHaveAttribute('aria-disabled', 'true');
        expect(onGenerate).not.toHaveBeenCalled();
    });
});
