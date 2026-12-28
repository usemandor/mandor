import { editorAt } from '@mandor/ui/testing/editors-in';
import { EditorRailButton } from '@mandor/ui';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConnectionComposer } from '../../../../src/renderer/features/connections/components/strip/ConnectionComposer.js';
import { ConnectionSchema } from '../../../../src/renderer/features/connections/components/strip/ConnectionSchema.js';

import { EVENT } from './connection-composer.test-data.js';
import { mount } from './connection-composer-harness.js';

import { AppProviders } from '../../support/app-providers.js';
import { flush } from '../../support/flush.js';

function formatButton(): HTMLElement {
    return screen.getByRole('button', { name: 'Format' });
}

describe('the connection composer', () => {
    /** The schema tab of the strip is the pane ConnectionSchema renders, in standard json. */
    it('offers the schema of the event in the standard language, and generates it', async () => {
        expect(ConnectionSchema).toBeDefined();

        const schemas: string[] = [];
        const onSchemaChange = (schema: string): void => {
            schemas.push(schema);
        };

        render(
            <AppProviders>
                <ConnectionSchema
                    broken={[]}
                    connectionId="alpha"
                    event={EVENT}
                    onSchemaChange={onSchemaChange}
                    payloadType="json"
                />
            </AppProviders>,
        );

        expect((await editorAt(0)).language()).toBe('json');
    });

    /** Formatting is rewriting, not checking: the declared format is what draws the button. */
    it('formats a json payload in place', async () => {
        mount({ event: EVENT, payloadType: 'json' });

        const editor = await editorAt(0);

        editor.typeOver('{"a":1}');
        fireEvent.click(formatButton());
        await flush();

        expect(editor.text()).toBe('{\n    "a": 1\n}');
    });

    /** Formatting moves whitespace and nothing else: what a person wrote to remember stays. */
    it('formats a payload with its comments and templates where they were written', async () => {
        mount({ event: EVENT, payloadType: 'json' });

        const editor = await editorAt(0);

        editor.typeOver('{"id":{{pedidoId}}, // el pedido\n"ok":true}');
        fireEvent.click(formatButton());
        await flush();

        expect(editor.text()).toBe('{\n    "id": {{pedidoId}}, // el pedido\n    "ok": true\n}');
    });

    /** A draft being written is text, whatever it will be sent as: it is never shown as bytes. */
    it('writes a binary payload as text', async () => {
        mount({ event: { ...EVENT, payload: 'hola' }, payloadType: 'binary' });

        const editor = await editorAt(0);

        expect(editor.language()).toBe('plaintext');
        expect(editor.readOnly()).toBe(false);
    });

    it('draws no format button while the declared format is text', async () => {
        mount({ event: { ...EVENT, payload: '{"a":1}' }, payloadType: 'text' });
        await editorAt(0);

        expect(screen.queryByRole('button', { name: 'Format' })).toBeNull();
    });

    it('draws the format button while the format is json, parse or not', async () => {
        mount({ event: { ...EVENT, payload: 'hola' }, payloadType: 'json' });
        await editorAt(0);

        expect(formatButton()).toBeEnabled();
    });

    /** The way the payload is read is a button of the rail, and what is picked is what is told. */
    it('reads the payload in the language picked from the rail', async () => {
        mount({ event: { ...EVENT, payload: 'hola' }, payloadType: 'json' });
        await editorAt(0);

        expect(screen.getByRole('button', { name: 'Language' })).toHaveAttribute(
            'data-icon',
            'json',
        );

        fireEvent.keyDown(screen.getByRole('button', { name: 'Language' }), { key: 'Enter' });
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Text' }));

        expect(screen.getByRole('button', { name: 'Language' })).toHaveAttribute(
            'data-icon',
            'text',
        );
        expect(screen.queryByRole('button', { name: 'Format' })).toBeNull();
    });

    it('leads its rail with what its owner writes inside it', async () => {
        render(
            <AppProviders>
                <ConnectionComposer
                    connectionId="alpha"
                    environment={undefined}
                    event={EVENT}
                    onBinaryEncodingChange={() => undefined}
                    onPayloadChange={() => undefined}
                    onPayloadTypeChange={() => undefined}
                    onVariablesChange={() => undefined}
                    payloadType="json"
                >
                    <EditorRailButton icon="send" label="Lead" />
                </ConnectionComposer>
            </AppProviders>,
        );
        await editorAt(0);

        expect(
            within(screen.getByRole('toolbar')).getAllByRole('button').at(0),
        ).toHaveAccessibleName('Lead');
    });
});
