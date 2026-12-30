import { itemResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { modelsStore } from '@mandor/models';
import type { SendableItem, SendableOf } from '@mandor/schema';
import { askArrival, bridge, shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestBodySchema } from '../../../../src/renderer/features/requests/components/body/RequestBodySchema.js';
import { RequestSections } from '../../../../src/renderer/features/requests/components/panel/RequestSections.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpItem } from '../../support/http-item.js';

const RESOURCE = itemResource('Local', 'local', 'crear-pedido');

const SCHEMA = '{"type":"object","properties":{"id":{"type":"integer"}}}';

function json(content: string, bodySchema?: string): SendableOf<'request'> {
    return {
        ...httpItem({ name: 'pedido' }),
        body: { content, type: 'json' },
        bodySchema,
    };
}

function draw(request: SendableItem, onChange = vi.fn()): void {
    render(
        <RequestSections
            environment={undefined}
            onChange={onChange}
            onVariablesChange={() => undefined}
            request={request}
            resource={RESOURCE}
        />,
        { wrapper: AppProviders },
    );
}

describe('the schema of the body of a request', () => {
    beforeEach(() => {
        shellStore.getState().reset();
    });

    afterEach(() => {
        cleanup();
        // Any act of the person drops what was asked for.
        fireEvent.pointerDown(window);
        shellStore.getState().reset();
    });

    it('lands the caret on the call somebody asked to be taken to', async () => {
        const schema = '{ "$ref": "Pedido" }';

        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));
        draw(json('{}', schema));
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));
        const editor = await editorAt(0);

        act(() => {
            askArrival({ resource: RESOURCE, part: 'schema', name: 'Pedido' });
        });

        expect(editor.caret()).toBe(schema.indexOf('Pedido') + 'Pedido'.length);
        vi.restoreAllMocks();
    });

    it('marks a model there is none of, with no dot saying the body keeps it', async () => {
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));
        shellStore.setState({ activeWorkspaceId: 'bodies' });
        modelsStore.getState().setTree([]);
        draw(json('{"id": 1}', '{"$ref": "Pedido"}'));

        const tab = screen.getByRole('tab', { name: 'Schema' });

        expect(tab.querySelector('[data-part="tabs-filled"]')).toBeNull();

        fireEvent.mouseDown(tab);

        const schema = await editorAt(0, byPart('request-body-schema'));

        expect(schema.marks()).toEqual(['No model is called “Pedido”']);
        expect(tab.querySelector('[data-part="tabs-filled"]')).toBeNull();
        vi.restoreAllMocks();
    });

    it('writes the schema the json body tells from its own tab', async () => {
        const onChange = vi.fn();

        draw(json('{"id": 1}'), onChange);
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));

        expect(await screen.findByRole('group', { name: 'Schema of the body' })).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Generate from body' }));

        expect(onChange).toHaveBeenCalledWith({
            bodySchema: expect.stringContaining('"id"') as unknown,
        });
    });

    it('writes the body the schema asks for from the band of the body', () => {
        const onChange = vi.fn();

        draw(json('', SCHEMA), onChange);
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Body' }));
        fireEvent.click(screen.getByRole('button', { name: 'Generate from schema' }));

        expect(onChange).toHaveBeenCalledWith({
            body: { content: expect.stringContaining('"id"') as unknown, type: 'json' },
        });
    });

    it.each([
        [undefined, 'Write a schema first'],
        ['{ "type": ', 'The schema has errors'],
    ])('keeps the generation of the body off over the schema %j', async (schema, reason) => {
        draw(json('{"id": 1}', schema));
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Body' }));

        const generate = screen.getByRole('button', { name: 'Generate from schema' });

        fireEvent.focus(generate);

        expect(generate).toHaveAttribute('aria-disabled', 'true');
        expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    });

    it.each([
        ['', 'Write a body first'],
        ['{ "id": ', 'The body has errors'],
    ])('keeps the generation of the schema off over the body %j', async (content, reason) => {
        draw(json(content));
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));

        const generate = await screen.findByRole('button', { name: 'Generate from body' });

        fireEvent.focus(generate);

        expect(generate).toHaveAttribute('aria-disabled', 'true');
        expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    });

    it('offers no generation in the pane when there is nothing to generate from', async () => {
        render(
            <RequestBodySchema
                body={{ content: 'hola', type: 'text' }}
                broken={[]}
                generation={undefined}
                onSchemaChange={() => undefined}
                resource={RESOURCE}
                schema={SCHEMA}
            />,
            { wrapper: AppProviders },
        );

        expect(await screen.findByRole('group', { name: 'Schema of the body' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Generate from body' })).toBeNull();
    });
});
