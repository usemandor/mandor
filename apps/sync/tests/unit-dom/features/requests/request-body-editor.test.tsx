import type { FileChoices } from '@mandor/env';
import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RequestBodyEditor } from '../../../../src/renderer/features/requests/components/body/RequestBodyEditor.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import type { RequestBody } from '@mandor/schema';

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
});

const NO_FILES: FileChoices = {
    absent: new Set(),
    chosen: new Map(),
    forget: () => undefined,
    pick: () => Promise.resolve([]),
};

function tree(
    body: RequestBody,
    onChange: (body: RequestBody) => void,
    files: FileChoices = NO_FILES,
): React.ReactElement {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <RequestBodyEditor
                    body={body}
                    environment={undefined}
                    files={files}
                    modelKey="r1"
                    onChange={onChange}
                    onVariablesChange={() => undefined}
                />
            </TooltipProvider>
        </MessagesProvider>
    );
}

function draw(body: RequestBody, onChange: (body: RequestBody) => void = () => undefined): void {
    render(tree(body, onChange));
}

function openKinds(): void {
    fireEvent.keyDown(screen.getByRole('button', { name: 'Body type' }), { key: 'Enter' });
}

const EDITORS = '[data-part="request-body-editor"] [data-part="code-editor"]';

describe('the editor of the body: the RequestBodyChoices, then the RequestBodyView and rail of its kind', () => {
    it('offers the kinds to start from while the request has no body, with no rail', () => {
        draw({ type: 'none' });

        expect(screen.getByRole('group', { name: 'Body type' })).toBeVisible();
        expect(screen.queryByRole('toolbar')).toBeNull();
        expect(document.querySelector(EDITORS)).toBeNull();
    });

    it('a json body is written in the one editor of the app, with its rail beside it', async () => {
        draw({ content: '', type: 'json' });

        await waitFor(() => {
            expect(document.querySelector(EDITORS)).toBeInTheDocument();
        });
        expect(screen.getByRole('toolbar', { name: 'Editor actions' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Format' })).toBeVisible();
    });

    it('switching the kind starts the body of that kind, empty', async () => {
        const onChange = vi.fn();

        draw({ content: '', type: 'json' }, onChange);
        openKinds();
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'URL-encoded' }));

        expect(onChange).toHaveBeenCalledWith({ fields: [], type: 'urlencoded' });
    });

    it('switching among the text kinds keeps the text the person wrote', async () => {
        const onChange = vi.fn();

        draw({ content: '{ "a": 1 }', type: 'json' }, onChange);
        openKinds();
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Text' }));

        expect(onChange).toHaveBeenCalledWith({ content: '{ "a": 1 }', type: 'text' });
    });

    it('goes back to no body from the rail, and the cards come back', async () => {
        const onChange = vi.fn();

        draw({ content: '', type: 'json' }, onChange);
        openKinds();
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'None' }));

        expect(onChange).toHaveBeenCalledWith({ type: 'none' });
    });

    it('an urlencoded body draws its fields as lines', () => {
        draw({ fields: [{ enabled: true, key: 'user', value: 'mandor' }], type: 'urlencoded' });

        expect(screen.getAllByRole('textbox', { name: 'Key' })[0]).toHaveTextContent('user');
    });

    it('a binary body shows the name of its file, never where it is', () => {
        draw({ file: 'files/0a1b/a.png', type: 'binary' });

        expect(screen.getByRole('button', { name: 'a.png' })).toBeVisible();
        expect(document.body).not.toHaveTextContent('files/');
        expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('a binary body names the file chosen on this computer by its field, one alone', async () => {
        const onChange = vi.fn();
        const local = { id: 'f1' };
        const pick = vi.fn(() => Promise.resolve([local]));

        render(tree({ file: '', type: 'binary' }, onChange, { ...NO_FILES, pick }));
        fireEvent.click(screen.getByRole('button', { name: 'Choose file' }));

        await waitFor(() => {
            expect(onChange).toHaveBeenCalledWith({ file: '', local, type: 'binary' });
        });
        expect(pick).toHaveBeenCalledWith(false, undefined);
    });

    it('a binary body lets go of its file', () => {
        const onChange = vi.fn();

        draw({ file: 'files/a.png', type: 'binary' }, onChange);
        fireEvent.click(screen.getByRole('button', { name: 'Remove the file' }));

        expect(onChange).toHaveBeenCalledWith({ file: '', type: 'binary' });
    });
});

describe('what was written in the kind of body a request leaves', () => {
    const WRITTEN = { content: '{ "a": 1 }', type: 'json' } as const;
    const FIELDS: RequestBody = {
        fields: [{ enabled: true, key: 'user', value: 'mandor' }],
        type: 'urlencoded',
    };

    async function choose(name: string): Promise<void> {
        openKinds();
        fireEvent.click(await screen.findByRole('menuitemradio', { name }));
    }

    /** Draws the body and keeps drawing whatever the picker makes of it, as the panel does. */
    function panel(start: RequestBody): { current: () => RequestBody } {
        let body = start;
        const onChange = (next: RequestBody): void => {
            body = next;
            view.rerender(tree(body, onChange));
        };

        const view = render(tree(body, onChange));

        return { current: () => body };
    }

    it('comes back when the request returns to it', async () => {
        const { current } = panel(WRITTEN);

        await choose('URL-encoded');
        await choose('JSON');

        expect(current()).toEqual(WRITTEN);
    });

    it('comes back after no body at all, read as the kind now asked for', async () => {
        const { current } = panel(WRITTEN);

        await choose('None');
        fireEvent.click(screen.getByRole('button', { name: 'XML' }));

        expect(current()).toEqual({ content: WRITTEN.content, type: 'xml' });
    });

    it('keeps the fields of a form apart from the text', async () => {
        const { current } = panel(FIELDS);

        await choose('Text');
        await choose('URL-encoded');

        expect(current()).toEqual(FIELDS);
    });

    it('is let go with the request', async () => {
        const { current } = panel(WRITTEN);

        await choose('URL-encoded');
        requestsStore.getState().forget('r1');
        await choose('JSON');

        expect(current()).toEqual({ content: '', type: 'json' });
    });
});
