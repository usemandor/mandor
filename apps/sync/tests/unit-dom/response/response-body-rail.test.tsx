import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    ResponseBodyRail,
    type ResponseBodyActions,
} from '../../../src/renderer/response/ResponseBodyRail.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

function actions(over: Partial<ResponseBodyActions> = {}): ResponseBodyActions {
    return {
        copy: vi.fn(),
        save: vi.fn(),
        setFormat: vi.fn(),
        setPreview: vi.fn(),
        setWrap: vi.fn(),
        ...over,
    };
}

type Show = { preview?: boolean | null; wrap?: boolean | null };

function draw(acts: ResponseBodyActions, show: Show = {}): void {
    render(
        <ResponseBodyRail
            actions={acts}
            show={{
                format: 'json',
                preview: show.preview ?? null,
                wrap: show.wrap === undefined ? true : show.wrap,
            }}
        />,
        { wrapper: AppProviders },
    );
}

function names(): (string | null)[] {
    return screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
}

describe('the rail of ResponseBodyRail beside a body, with its BodyFormatPalette', () => {
    it('is the rail of the app, named as the others', () => {
        draw(actions());

        expect(screen.getByRole('toolbar', { name: 'Editor actions' })).toBeVisible();
        expect(document.querySelector('[data-part="response-body-band"]')).toBeNull();
    });

    it('names what it holds in order: the format, the layout, a line, then copy and save', () => {
        draw(actions(), { preview: false });

        expect(names()).toEqual(['Body format', 'Preview', 'Wrap long lines', 'Copy', 'Save']);
        expect(
            screen.getByRole('toolbar').querySelector('[data-part="editor-rail-rule"]'),
        ).not.toBeNull();
    });

    it('offers the formats from one palette, languages first and the bytes after', async () => {
        const acts = actions();

        draw(acts);
        fireEvent.keyDown(screen.getByRole('button', { name: 'Body format' }), { key: 'Enter' });

        const menu = await screen.findByRole('menu');

        expect(
            [...menu.querySelectorAll('[data-part="editor-rail-palette-group"]')].map(
                (group) => group.querySelectorAll('[role="menuitemradio"]').length,
            ),
        ).toEqual([5, 3]);
        expect(within(menu).getByRole('menuitemradio', { name: 'JSON' })).toBeChecked();

        fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Base64' }));

        expect(acts.setFormat).toHaveBeenCalledExactlyOnceWith('base64');
    });

    it('offers the preview only for what can be drawn, and says when it is on', () => {
        const acts = actions();

        draw(acts);

        expect(screen.queryByRole('button', { name: 'Preview' })).toBeNull();

        cleanup();
        draw(acts, { preview: false });
        fireEvent.click(screen.getByRole('button', { name: 'Preview' }));

        expect(acts.setPreview).toHaveBeenCalledWith(true);
        expect(screen.getByRole('button', { name: 'Preview' })).toHaveAttribute(
            'aria-pressed',
            'false',
        );

        cleanup();
        draw(acts, { preview: true });

        expect(screen.getByRole('button', { name: 'Preview' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
    });

    it('wraps long lines on a switch, and has none where there are no lines', () => {
        const acts = actions();

        draw(acts);
        fireEvent.click(screen.getByRole('button', { name: 'Wrap long lines' }));

        expect(acts.setWrap).toHaveBeenCalledWith(false);
        expect(screen.getByRole('button', { name: 'Wrap long lines' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );

        cleanup();
        draw(acts, { wrap: null });

        expect(screen.queryByRole('button', { name: 'Wrap long lines' })).toBeNull();
    });

    it('copies and saves through what it was given', () => {
        const acts = actions();

        draw(acts);
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect(acts.copy).toHaveBeenCalledTimes(1);
        expect(acts.save).toHaveBeenCalledTimes(1);
    });

    it('has no copy when there is nothing on screen to copy', () => {
        draw(actions({ copy: null }));

        expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
    });
});
