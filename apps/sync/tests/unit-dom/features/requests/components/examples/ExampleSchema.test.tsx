import { success } from '@mandor/ipc';
import { WorkspaceModels } from '@mandor/models';
import { askArrival, bridge, shellStore, TabProvider } from '@mandor/shell';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExampleSchema } from '../../../../../../src/renderer/features/requests/components/examples/ExampleSchema.js';
import { compareExample } from '../../../../../../src/renderer/features/requests/lib/compare/compare-example.js';
import { AppProviders } from '../../../../support/app-providers.js';
import { httpResponseWith, STORED_BODY, textBody } from '../../../../support/http-response.js';

afterEach(cleanup);

const SCHEMA = '{"type": "object", "properties": {"id": {"type": "string"}}}';

/**
 * A recursive reference to itself is not seen before the checker runs out of stack, and each level
 * under it is stack the checker spends without a slow turn of the loop.
 */
const NEVER_ENDS = `{"$schema":"https://json-schema.org/draft/2019-09/schema","allOf":[${'{"allOf":['.repeat(20)}{"$recursiveRef":"#"}${']}'.repeat(20)}]}`;

/** The answer `{"id": 2}` came with a 401 and was set against the schema given. */
function answeredAgainst(schema: string) {
    const example = {
        body: '{"id":"a"}',
        contentType: 'application/json',
        name: 'x',
        status: '401',
    };

    return compareExample(
        example,
        httpResponseWith({ body: textBody('{"id":2}'), status: 401 }),
        schema,
    );
}

type Props = Partial<Parameters<typeof ExampleSchema>[0]>;

function draw(props: Props = {}) {
    const onChange = vi.fn();
    const onGenerate = vi.fn();

    render(
        <ExampleSchema
            modelKey="mandor://x#1"
            onChange={onChange}
            onGenerate={onGenerate}
            status="401"
            text={undefined}
            {...props}
        />,
        { wrapper: AppProviders },
    );

    return { onChange, onGenerate };
}

describe('the Schema tab of an example (ExampleSchema)', () => {
    it('says there is no schema for the status and offers to write it from the body', () => {
        const { onGenerate } = draw();

        expect(screen.getByRole('heading', { name: 'No schema for 401' })).toBeVisible();
        expect(screen.getByText(/^It is generated from the expected body/u)).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Generate from the body' }));

        expect(onGenerate).toHaveBeenCalledOnce();
    });

    it('offers to write it again from its rail, with no band over the text', () => {
        const { onGenerate } = draw({ text: '{"type":"object"}' });

        expect(screen.getByRole('toolbar', { name: 'Editor actions' })).toBeVisible();
        expect(document.querySelector('[data-part="example-schema-bar"]')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Regenerate from the body' }));

        expect(onGenerate).toHaveBeenCalledOnce();
    });

    it('lays the text out from its rail', async () => {
        const { onChange } = draw({ text: '{"type":"object"}' });

        await editorAt(0);
        fireEvent.click(screen.getByRole('button', { name: 'Format' }));

        await waitFor(() => {
            expect(onChange).toHaveBeenLastCalledWith('{\n    "type": "object"\n}');
        });
    });

    it('tells why the text cannot be read, and keeps the editor', () => {
        draw({ error: 'Unexpected end of JSON', text: '{"type":' });

        expect(screen.getByText('Unexpected end of JSON')).toBeVisible();
        expect(screen.getByRole('toolbar', { name: 'Editor actions' })).toBeVisible();
    });

    it('lists under the text the rules the last answer broke, and selects the one taken', async () => {
        draw({ comparison: answeredAgainst(SCHEMA), text: SCHEMA });

        const editor = await editorAt(0);

        expect(screen.getByRole('region', { name: 'Received 401 · 1 problem' })).toBeVisible();

        act(() => {
            fireEvent.click(screen.getByRole('option', { name: /^must be string/u }));
        });

        expect(editor.selected()).toBe('"string"');
    });

    it('lists nothing when the answer was set against the schema of another status', () => {
        draw({ comparison: answeredAgainst('{"type": "array"}'), text: SCHEMA });

        expect(screen.queryByRole('region', { name: /^Received/u })).toBeNull();
    });

    it('says the received body was not checked, instead of listing no broken rule', () => {
        const example = { body: '', contentType: 'application/json', name: 'x', status: '401' };
        const response = httpResponseWith({ body: STORED_BODY, status: 401 });

        draw({ comparison: compareExample(example, response, SCHEMA), text: SCHEMA });

        expect(screen.getByText('The received body was not checked')).toBeVisible();
    });

    it('says a schema that could not be applied left the body unchecked', () => {
        draw({ comparison: answeredAgainst(NEVER_ENDS), text: NEVER_ENDS });

        expect(
            screen.getByText('The received body could not be checked against this schema'),
        ).toBeVisible();
    });

    it('writes the options of the schema into its text', () => {
        const { onChange } = draw({ text: '{"properties": {"id": {}}}' });

        fireEvent.click(screen.getByRole('button', { name: 'Schema options' }));
        fireEvent.click(screen.getByRole('switch', { name: 'Refuse undeclared properties' }));

        expect(onChange).toHaveBeenCalledWith(
            expect.stringContaining('"unevaluatedProperties": false'),
        );
    });

    it('keeps the way to write it again off while the body gives nothing to write it from', () => {
        const { onGenerate } = draw({
            generateOff: 'The body has errors',
            text: '{"type":"object"}',
        });
        const regenerate = screen.getByRole('button', { name: 'Regenerate from the body' });

        fireEvent.click(regenerate);

        expect(regenerate).toHaveAttribute('aria-disabled', 'true');
        expect(onGenerate).not.toHaveBeenCalled();
    });
});

describe('the Schema tab of an example and the models', () => {
    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        shellStore.getState().reset();
    });

    it('offers a model before there is any schema, and writes it as the whole one', async () => {
        const tree = [
            { kind: 'model' as const, path: 'Pedido.model.yaml', name: 'Pedido', title: 'Pedido' },
        ];

        vi.spyOn(bridge.model, 'list').mockResolvedValue(success(tree));
        shellStore.setState({ activeWorkspaceId: 'empty-example' });
        // The app lists the models of the open workspace; the view only reads them.
        render(
            <AppProviders>
                <WorkspaceModels />
            </AppProviders>,
        );

        const { onChange } = draw();

        fireEvent.click(screen.getByRole('button', { name: 'Use a model' }));

        const option = await screen.findByRole('option', { name: 'Pedido' });

        expect(screen.queryByRole('option', { name: 'Save this schema as a model' })).toBeNull();

        fireEvent.click(option);

        expect(JSON.parse(String(onChange.mock.lastCall?.[0]))).toEqual({ $ref: 'Pedido' });
    });

    it('says why the schema proves nothing when a model is missing', () => {
        draw({
            modelNote: 'Not checked: no model is called Pedido',
            text: '{"$ref": "Pedido"}',
            unproven: true,
        });

        expect(screen.getByText('Not checked: no model is called Pedido')).toBeVisible();
    });
});

describe('being taken into the schema of a response', () => {
    it('lands the caret on the call to the model, in the tab asked for', async () => {
        const text = '{ "$ref": "Pedido" }';
        const resource = 'mandor://ejemplo';

        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));
        render(
            <TabProvider value={{ resource, tabId: resource }}>
                <ExampleSchema
                    modelKey={`${resource}#1`}
                    onChange={() => undefined}
                    onGenerate={() => undefined}
                    status="200"
                    text={text}
                />
            </TabProvider>,
            { wrapper: AppProviders },
        );
        const editor = await editorAt(0);

        act(() => {
            askArrival({ resource, part: 'response-schema', name: 'Pedido' });
        });

        expect(editor.caret()).toBe(text.indexOf('Pedido') + 'Pedido'.length);
        vi.restoreAllMocks();
    });
});
