import { editorAt } from '@mandor/ui/testing/editors-in';
import { validateValue, compileSchema, type SchemaIssue } from '@mandor/validate';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResponsePanel } from '../../../src/renderer/response/ResponsePanel.js';
import {
    ResponseSchema,
    type AnswerSchema,
} from '../../../src/renderer/response/ResponseSchema.js';
import { AppProviders } from '../support/app-providers.js';
import { httpResponseWith, textBody } from '../support/http-response.js';

afterEach(cleanup);

const SCHEMA = '{"type": "object", "properties": {"id": {"type": "string"}}}';

function brokenBy(value: unknown): SchemaIssue[] {
    const compiled = compileSchema(SCHEMA);

    return (compiled.ok ? validateValue(compiled.schema, value) : null) ?? [];
}

function draw(props: Partial<ComponentProps<typeof ResponseSchema>> = {}) {
    const handlers = { onChange: vi.fn(), onChoose: vi.fn(), onGenerate: vi.fn() };

    render(
        <ResponseSchema
            chosen="lista"
            examples={[
                { key: 'lista', name: 'Lista' },
                { key: 'paginado', name: 'Paginado' },
            ]}
            issues={[]}
            judged="{}"
            modelKey="r1#schema"
            status={200}
            text={SCHEMA}
            {...handlers}
            {...props}
        />,
        { wrapper: AppProviders },
    );

    return handlers;
}

describe('the schema an answer answers to (ResponseSchema)', () => {
    it('selects in the schema the rule a listed problem broke', async () => {
        draw({ issues: brokenBy({ id: 1 }), judged: '{"id": 1}' });

        const editor = await editorAt(0);

        expect(screen.getByRole('region', { name: 'Received 200 · 1 problem' })).toBeVisible();

        act(() => {
            fireEvent.click(screen.getByRole('option', { name: /^must be string/u }));
        });

        expect(editor.selected()).toBe('"string"');
        expect(screen.getByRole('option', { name: /^must be string/u })).toHaveTextContent(
            /^\$\.idtypeLn 1must be string.*expectedstringreceivedinteger1$/u,
        );
    });

    it('lists nothing under an answer that keeps every rule', () => {
        draw();

        expect(screen.queryByRole('region', { name: /^Received/u })).toBeNull();
    });

    it('says the received body was not checked', () => {
        draw({ judged: '', unread: true });

        expect(screen.getByText('The received body was not checked')).toBeVisible();
    });

    /** The words are those of `useUncheckedNote`, which both Schema views ask. */
    it('says the schema could not check the received body', () => {
        draw({ unapplied: true });

        expect(
            screen.getByText('The received body could not be checked against this schema'),
        ).toBeVisible();
    });

    it('names the model it could not check the received body by', () => {
        draw({ modelNote: 'Not checked: no model is called Pedido', unproven: true });

        expect(screen.getByText('Not checked: no model is called Pedido')).toBeVisible();
    });

    it('is written where it is read, and written again from the response', async () => {
        const { onChange, onGenerate } = draw();
        const editor = await editorAt(0);

        expect(editor.readOnly()).toBe(false);

        editor.typeOver('{"type": "array"}');

        expect(onChange).toHaveBeenLastCalledWith('{"type": "array"}');

        fireEvent.click(screen.getByRole('button', { name: 'Generate from the response' }));

        expect(onGenerate).toHaveBeenCalledOnce();
    });

    it('offers the other examples of the status from its rail, with the chosen one marked', async () => {
        const { onChoose } = draw();
        const choice = screen.getByRole('button', { name: 'Example of the schema' });

        fireEvent.keyDown(choice, { key: 'Enter' });

        expect(await screen.findByRole('menuitemradio', { name: 'Lista' })).toBeChecked();

        fireEvent.click(screen.getByRole('menuitemradio', { name: 'Paginado' }));

        expect(onChoose).toHaveBeenCalledWith('paginado');
    });

    it('has no list to open when the status has one example only', () => {
        draw({ examples: [{ key: 'lista', name: 'Lista' }] });

        expect(screen.queryByRole('button', { name: 'Example of the schema' })).toBeNull();
    });

    it('keeps the generation off while the response gives nothing to write from', () => {
        const { onGenerate } = draw({ generateOff: 'The body has errors' });
        const generate = screen.getByRole('button', { name: 'Generate from the response' });

        fireEvent.click(generate);

        expect(generate).toHaveAttribute('aria-disabled', 'true');
        expect(onGenerate).not.toHaveBeenCalled();
    });
});

describe('the dot of the Schema section of an answer', () => {
    const schema: AnswerSchema = {
        chosen: 'lista',
        examples: [{ key: 'lista', name: 'Lista' }],
        issues: [],
        judged: '{}',
        modelKey: 'r1#schema',
        onChange: vi.fn(),
        onChoose: vi.fn(),
        onGenerate: vi.fn(),
        text: SCHEMA,
    };

    function dot(changes: Partial<AnswerSchema>): Element | null {
        render(
            <ResponsePanel
                resource="r1"
                response={httpResponseWith({ body: textBody('{}') })}
                schema={{ ...schema, ...changes }}
            />,
            { wrapper: AppProviders },
        );

        return screen
            .getByRole('tab', { name: 'Schema' })
            .querySelector('[data-part="tabs-filled"]');
    }

    it('is green once the answer was checked and kept every rule', () => {
        expect(dot({})).not.toBeNull();
    });

    it('is not there for an answer the schema proves nothing of', () => {
        expect(dot({ unproven: true })).toBeNull();
    });
});
