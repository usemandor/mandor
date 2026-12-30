import { envStore } from '@mandor/env';
import { openapiFormat } from '@mandor/interop-formats';
import type { RequestLine } from '@mandor/schema';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parse, stringify } from 'yaml';

import { RequestPairs } from '../../../../src/renderer/features/requests/components/pairs/RequestPairs.js';
import { AppProviders } from '../../support/app-providers.js';

const LIMIT = {
    name: 'limit',
    in: 'query',
    required: true,
    schema: { type: 'integer', format: 'int32', minimum: 1, maximum: 50 },
};

const DOCUMENT = stringify({
    openapi: '3.1.0',
    info: { title: 'Rooms', version: '1' },
    paths: {
        '/rooms': { get: { parameters: [LIMIT], responses: { '200': { description: 'ok' } } } },
    },
});

/** The request an import writes for the one operation, and the way back out with its query. */
async function imported() {
    const codec = await openapiFormat.load();
    const { resources } = await codec.read([{ path: 'api.yaml', text: DOCUMENT }], 'collection');
    const item = resources.find((each) => each.place === 'item');

    if (item === undefined) {
        throw new Error('the import wrote no request');
    }

    function exported(query: readonly RequestLine[]): unknown {
        const body = { ...item?.fields, query };
        const [file] = codec.documentsOf({
            name: 'Rooms',
            connections: [],
            environments: [],
            auth: undefined,
            globals: [],
            docs: [],
            graphqlSchemas: [],
            collections: [
                {
                    name: 'Rooms',
                    settings: { variables: [], auth: undefined, headers: [] },
                    folders: [],
                    items: [{ kind: 'request', name: 'List rooms', tags: [], body }],
                },
            ],
        });

        return parse(codec.textOf(file?.document ?? {}));
    }

    return { query: item.fields['query'] as RequestLine[], exported };
}

type HeldRowsProps = {
    lines: RequestLine[];
    onChange: (query: RequestLine[]) => void;
};

/** The table over rows that are kept, as the tab of a request keeps them. */
function HeldRows({ lines, onChange }: HeldRowsProps) {
    const [held, setHeld] = useState(lines);

    return (
        <RequestPairs
            environment={undefined}
            lines={held}
            onChange={(next) => {
                setHeld(next);
                onChange(next);
            }}
            onVariablesChange={() => undefined}
            part="query"
            title="Params"
        />
    );
}

function draw(lines: RequestLine[], onChange: (query: RequestLine[]) => void): void {
    render(<HeldRows lines={lines} onChange={onChange} />, { wrapper: AppProviders });
}

function openPanel(): HTMLElement {
    const [door] = screen.getAllByRole('button', { name: 'Type' });

    if (door === undefined) {
        throw new Error('the row offers no type panel');
    }

    fireEvent.click(door);

    return screen.getByRole('dialog', { name: 'Pair type' });
}

/** Types into one of the fields of the panel. */
function write(field: HTMLElement, text: string): void {
    fireEvent.focus(field);
    field.textContent = text;
    fireEvent.input(field);
}

afterEach(() => {
    cleanup();
    envStore.getState().reset();
});

describe('the contract of an imported parameter', () => {
    it('is what the type panel shows', async () => {
        const { query } = await imported();
        const onChange = vi.fn();

        draw(query, onChange);

        const panel = within(openPanel());

        expect(panel.getByRole('combobox', { name: 'Type' })).toHaveTextContent('integer');
        expect(panel.getByRole('switch', { name: 'Required' })).toBeChecked();
        expect(panel.getByRole('textbox', { name: 'Min value' })).toHaveTextContent('1');
        expect(panel.getByRole('textbox', { name: 'Max value' })).toHaveTextContent('50');
        expect(onChange).not.toHaveBeenCalled();
    });

    it('leaves in the exported document with what was changed there, and nothing else', async () => {
        const { query, exported } = await imported();
        let lines = query;

        draw(query, (next) => {
            lines = next;
        });

        const panel = within(openPanel());

        fireEvent.click(panel.getByRole('switch', { name: 'Required' }));
        write(panel.getByRole('textbox', { name: 'Max value' }), '20');

        expect(exported(lines)).toMatchObject({
            paths: {
                '/rooms': {
                    get: {
                        parameters: [
                            {
                                name: 'limit',
                                in: 'query',
                                schema: {
                                    type: 'integer',
                                    format: 'int32',
                                    minimum: 1,
                                    maximum: 20,
                                },
                            },
                        ],
                    },
                },
            },
        });
        // A parameter nobody has to send says nothing of it.
        expect(exported(lines)).not.toHaveProperty([
            'paths',
            '/rooms',
            'get',
            'parameters',
            0,
            'required',
        ]);
    });
});
