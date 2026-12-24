import { editorAt } from '@mandor/ui/testing/editors-in';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MessageStrip } from '../../../../src/renderer/features/messages/components/strip/MessageStrip.js';

import type { OutboundTarget } from '../../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../../src/renderer/outbound/outbound-registry.js';

import { AppProviders } from '../../support/app-providers.js';
import { outboundPortOf } from '../../support/outbound-port-of.js';

const RESOURCE = 'mandor://local/events/message/pedido-creado';

type Section = 'description' | 'payload' | 'schema';

const GATEWAY: OutboundTarget = {
    environmentId: null,
    id: 'gateway',
    live: true,
    name: 'Gateway',
    transport: 'websocket',
    url: 'ws://host',
};

function draw(section: Section = 'payload', schema = '', payload = '{ "id": 1 }') {
    const onDescriptionChange = vi.fn();
    const onGenerateSchema = vi.fn();
    const onPayloadChange = vi.fn();
    const onSchemaChange = vi.fn();
    const onSectionChange = vi.fn();
    const onPayloadTypeChange = vi.fn();
    const onSend = vi.fn();
    const strip = (open: Section) => (
        <AppProviders>
            <MessageStrip
                description="Lo que avisa"
                kind="message"
                onDescriptionChange={onDescriptionChange}
                onGenerateSchema={onGenerateSchema}
                onNewConnection={() => undefined}
                onPayloadChange={onPayloadChange}
                onPayloadTypeChange={onPayloadTypeChange}
                onSchemaChange={onSchemaChange}
                onSectionChange={onSectionChange}
                onSend={onSend}
                payload={payload}
                payloadLanguage="jsonc"
                payloadType="json"
                resource={RESOURCE}
                schema={schema}
                section={open}
            />
        </AppProviders>
    );
    const { rerender } = render(strip(section));

    return {
        onDescriptionChange,
        onGenerateSchema,
        onPayloadChange,
        onPayloadTypeChange,
        onSchemaChange,
        onSectionChange,
        onSend,
        /** The holder opens another section, as it does once the reader has asked for it. */
        openSection: (open: Section) => {
            rerender(strip(open));
        },
    };
}

describe('the strip of a message', () => {
    /** Reading what the message is for must not cost the payload that was half written. */
    /** What nobody reads is not built: the description waits until it is asked for. */
    it('draws the description the first time it is read, as a page', () => {
        const { openSection } = draw('payload');

        expect(screen.getByRole('tab', { name: 'Description' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Message editor' })).toBeVisible();
        expect(screen.queryByText('Lo que avisa')).toBeNull();

        openSection('description');

        expect(screen.getByText('Lo que avisa')).toBeVisible();
        expect(screen.queryByRole('group', { name: 'Description editor' })).toBeNull();
    });

    it('hides the section nobody is reading instead of taking it away', () => {
        const { openSection } = draw('description');

        openSection('payload');

        expect(screen.getByText('Lo que avisa')).not.toBeVisible();
        expect(screen.getByRole('group', { name: 'Message editor' })).toBeVisible();
    });

    it('asks the holder when the reader moves to another section', () => {
        const { onSectionChange } = draw('payload');

        // The strip is Radix tabs: a section is taken with the pointer going down on it.
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Description' }));

        expect(onSectionChange).toHaveBeenCalledWith('description');
    });

    it('writes the description while it is typed', async () => {
        const { onDescriptionChange } = draw('description');

        fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
        (await editorAt(0, screen.getByRole('group', { name: 'Description editor' }))).typeOver(
            'Aviso de stock',
        );

        expect(onDescriptionChange).toHaveBeenCalledWith('Aviso de stock');
    });

    it('writes the payload through its own editor, with the templates untouched', async () => {
        const { onPayloadChange } = draw('payload');

        // The description is drawn once it is read, so the payload is the one editor.
        (await editorAt(0)).typeOver('{ "id": "{{otroId}}" }');

        expect(onPayloadChange).toHaveBeenCalledWith('{ "id": "{{otroId}}" }');
    });

    /** The rail beside each section leads with the same send and the way the payload is read. */
    it.each(['description', 'schema', 'payload'] as const)(
        'leads the rail of the %s section with the send and the payload type',
        (section) => {
            draw(section);

            const names = within(screen.getByRole('toolbar', { name: 'Editor actions' }))
                .getAllByRole('button')
                .map((button) => button.getAttribute('aria-label'));

            expect(names.slice(0, 2)).toEqual(['Send', 'Payload type']);
        },
    );

    /** The doc has a rail of its own: the message hands it the buttons, so there is one bar. */
    it('draws one rail beside the description, with the way to write it under the send', () => {
        draw('description');

        const rail = screen.getByRole('toolbar', { name: 'Editor actions' });
        const send = within(rail).getByRole('button', { name: 'Send' });
        const edit = within(rail).getByRole('button', { name: 'Edit' });

        expect(screen.getAllByRole('toolbar')).toHaveLength(1);
        expect(send.compareDocumentPosition(edit)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('sends through the only live connection from the rail', () => {
        const release = registerOutboundPort(
            outboundPortOf({
                send: () => Promise.resolve(),
                subscribe: () => () => undefined,
                targets: () => [GATEWAY],
            }),
        );
        const { onSend } = draw('payload');

        fireEvent.click(screen.getByRole('button', { name: 'Send' }));

        expect(onSend).toHaveBeenCalledWith(GATEWAY);

        release();
    });

    it('tells the payload type picked from the rail', async () => {
        const { onPayloadTypeChange } = draw('payload');

        fireEvent.keyDown(screen.getByRole('button', { name: 'Payload type' }), { key: 'Enter' });
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Text' }));

        expect(onPayloadTypeChange).toHaveBeenCalledWith('text');
    });

    /** The button keeps its place: what changes is whether there is something to read. */
    it.each([
        ['', 'Write a schema first'],
        ['{ "type": ', 'The schema has errors'],
    ])('keeps the generation of the payload off over the schema %j', async (schema, reason) => {
        draw('payload', schema);

        const generate = screen.getByRole('button', { name: 'Generate from schema' });

        fireEvent.focus(generate);

        expect(generate).toHaveAttribute('aria-disabled', 'true');
        expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    });

    it('turns the generation of the payload on once the schema reads', () => {
        draw('payload', '{"type":"object"}');

        expect(screen.getByRole('button', { name: 'Generate from schema' })).not.toHaveAttribute(
            'aria-disabled',
        );
    });

    it.each([
        ['', 'Write a payload first'],
        ['{ "id": ', 'The payload has errors'],
    ])('keeps the generation of the schema off over the payload %j', async (payload, reason) => {
        draw('schema', '', payload);

        const generate = screen.getByRole('button', { name: 'Generate from body' });

        fireEvent.focus(generate);

        expect(generate).toHaveAttribute('aria-disabled', 'true');
        expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    });

    it('turns format off while the payload says nothing', () => {
        draw('payload', '', '  ');

        expect(screen.getByRole('button', { name: 'Format' })).toHaveAttribute(
            'aria-disabled',
            'true',
        );
    });
});
