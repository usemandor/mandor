import { success } from '@mandor/ipc';
import { modelsStore } from '@mandor/models';
import { createMessageItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageSheet } from '../../../../../../src/renderer/features/messages/components/sheet/MessageSheet.js';
import type { HeldMessage } from '../../../../../../src/renderer/features/messages/lib/held-message.js';
import { messagesStore } from '../../../../../../src/renderer/features/messages/messages-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/pedido-creado';

/** Longer than the pause the writer waits for. */
const AFTER_THE_PAUSE = 2000;

const MESSAGE: HeldMessage = {
    ...createMessageItem({ name: 'Pedido creado', payload: '{"id": 1}', payloadType: 'json' }),
    kind: 'message',
};

async function draw(changes: Partial<HeldMessage> = {}): Promise<void> {
    messagesStore.getState().setMessage(RESOURCE, { ...MESSAGE, ...changes });
    drawItem(RESOURCE, <MessageSheet />);
    await editorAt(0);

    // A message with nothing in its body opens written already.
    const edit = screen.queryByRole('button', { name: 'Edit' });

    if (edit !== null) {
        fireEvent.click(edit);
    }
}

function spyOnWrite() {
    return vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(success({}));
}

async function pause(): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);
    });
}

function button(name: string): HTMLElement {
    return screen.getByRole('button', { name });
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    messagesStore.getState().reset();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    messagesStore.getState().reset();
    shellStore.getState().reset();
});

describe('the schema on the sheet of a message', () => {
    it('writes the schema generated from the body once the pause is over', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw();
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));
        fireEvent.click(button('Generate from payload'));
        await pause();

        expect(String(write.mock.calls.at(-1)?.[0].fields['schema'])).toContain('"type": "number"');
    });

    it('generates a body from the schema, asking when the body departs', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw({
            payload: '{"id": "siete"}',
            schema: '{"type":"object","properties":{"id":{"type":"number"}}}',
        });
        fireEvent.click(button('Generate from schema'));

        expect(write).not.toHaveBeenCalled();

        fireEvent.click(button('Replace'));
        await pause();

        expect(String(write.mock.calls.at(-1)?.[0].fields['payload'])).not.toContain('siete');
    });

    /** A variable written bare has no type yet; what stands around it still says its own. */
    it('generates a schema from a body with a variable written bare', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw({ payload: '{"id": {{pedidoId}}, "total": 4}' });
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));
        fireEvent.click(button('Generate from payload'));
        await pause();

        const schema = String(write.mock.lastCall?.[0].fields['schema']);

        expect(schema).toContain('"total"');
        expect(schema).toContain('"id"');
    });

    it('leaves the schema alone when the body cannot be read', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw({ payload: '{"id": ' });
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));
        fireEvent.click(button('Generate from payload'));
        await pause();

        expect(write).not.toHaveBeenCalled();
    });

    it('marks the Schema tab while the body breaks a rule of it', async () => {
        await draw({ schema: '{"properties": {"id": {"type": "string"}}}' });

        const tab = screen.getByRole('tab', { name: /Schema/ });

        expect(tab).toHaveAttribute('data-broken');
    });

    /** The button keeps its place: what changes is whether there is something to read. */
    it.each([
        ['', 'Write a schema first'],
        ['{ "type": ', 'The schema has errors'],
    ])('keeps the generation of the body off over the schema %j', async (schema, reason) => {
        await draw({ schema });
        fireEvent.focus(button('Generate from schema'));

        expect(button('Generate from schema')).toHaveAttribute('aria-disabled', 'true');
        expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    });

    it.each([
        ['  ', 'Write a payload first'],
        ['{ "id": ', 'The payload has errors'],
    ])('says why no schema comes from the body %j', async (payload, reason) => {
        await draw({ payload });
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));
        fireEvent.focus(button('Generate from payload'));

        expect(button('Generate from payload')).toHaveAttribute('aria-disabled', 'true');
        expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    });

    it('turns format and the generation of a schema off over an empty body', async () => {
        await draw({ payload: '  ' });

        expect(button('Format')).toHaveAttribute('aria-disabled', 'true');

        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));

        expect(button('Generate from payload')).toHaveAttribute('aria-disabled', 'true');
    });

    it('picks how the body is read from the rail', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw();
        fireEvent.keyDown(button('Payload type'), { key: 'Enter' });
        await pause();
        fireEvent.click(screen.getByRole('menuitemradio', { name: 'Text' }));
        await pause();

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({ payloadType: 'text' });
    });
});

describe('a schema on the sheet calling a model there is none of', () => {
    it('marks the name in the text, written and read', async () => {
        vi.spyOn(window.mandor.model, 'schemas').mockResolvedValue(success([]));
        shellStore.setState({ activeWorkspaceId: 'events' });
        modelsStore.getState().setTree([]);

        await draw({ schema: '{"$ref": "Pedido"}' });
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));

        const written = await editorAt(0, byPart('sheet-schema-editor'));

        expect(written.marks()).toEqual(['No model is called “Pedido”']);

        fireEvent.click(button('View'));

        const read = await editorAt(0);

        expect(read.readOnly()).toBe(true);
        expect(read.marks()).toEqual(['No model is called “Pedido”']);
    });
});
