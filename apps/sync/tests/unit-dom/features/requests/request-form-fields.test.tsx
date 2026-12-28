import type { FileChoices } from '@mandor/env';
import { MessagesProvider } from '@mandor/i18n';
import type { RequestFormField } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RequestFormFields } from '../../../../src/renderer/features/requests/components/body/RequestFormFields.js';

afterEach(cleanup);

const FIELDS: RequestFormField[] = [
    { enabled: true, key: 'cv', kind: 'file', value: 'files/a.png' },
];

const NO_FILES: FileChoices = {
    absent: new Set(),
    chosen: new Map(),
    forget: () => undefined,
    pick: () => Promise.resolve([]),
};

type Changed = (fields: RequestFormField[]) => void;

/** The fields held the way the panel holds them: every change comes back as the next fields. */
function Held({ fields: initial, onChange }: { fields: RequestFormField[]; onChange: Changed }) {
    const [fields, setFields] = useState(initial);

    return (
        <RequestFormFields
            environment={undefined}
            fields={fields}
            files={NO_FILES}
            onChange={(next) => {
                setFields(next);
                onChange(next);
            }}
            onVariablesChange={() => undefined}
        />
    );
}

function draw(fields: RequestFormField[], onChange: Changed = () => undefined): HTMLElement {
    const { container } = render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <Held fields={fields} onChange={onChange} />
            </TooltipProvider>
        </MessagesProvider>,
    );

    return container;
}

function cell(container: HTMLElement, row: string, column: string): HTMLElement {
    const found = container.querySelector<HTMLElement>(
        `[data-kv-row="${row}"] [data-kv-cell="${column}"] [data-part="editable"]`,
    );

    if (found === null) {
        throw new Error(`no ${column} cell in row ${row}`);
    }

    return found;
}

function write(target: HTMLElement, text: string): void {
    fireEvent.focus(target);
    target.textContent = text;
    fireEvent.input(target);
}

function chooseKind(row: number, name: string): void {
    const box = screen.getAllByRole('combobox', { name: 'Field kind' })[row];

    if (box === undefined) {
        throw new Error('no kind box');
    }

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
}

function typeColumn(): HTMLElement | null {
    return screen.queryByRole('columnheader', { name: /Content-Type/u });
}

describe('the fields of a form body', () => {
    it('are one table, each with its kind beside its key, and no button to add one', () => {
        const container = draw(FIELDS);

        expect(screen.getByRole('table', { name: 'Form' })).toBeInTheDocument();
        expect(screen.getAllByRole('combobox', { name: 'Field kind' })[0]).toHaveTextContent(
            'File',
        );
        expect(cell(container, '0', 'key')).toHaveTextContent('cv');
        expect(screen.queryByRole('button', { name: 'Add entry' })).toBeNull();
    });

    it('end each row with the trash alone: the type of a part is its own column', () => {
        draw(FIELDS);

        expect(screen.getByRole('button', { name: 'Remove entry' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Type' })).toBeNull();
    });

    it('show the content type column only when a field carries one', () => {
        draw(FIELDS);

        expect(typeColumn()).toBeNull();
        cleanup();

        draw([{ ...FIELDS[0], contentType: 'image/png' } as RequestFormField]);

        expect(typeColumn()).toBeInTheDocument();
    });

    it('keep the column once the last type is erased, so the cell does not vanish', () => {
        const onChange = vi.fn();
        const container = draw(
            [{ contentType: 'a/b', enabled: true, key: 'k', kind: 'text', value: '' }],
            onChange,
        );

        write(cell(container, '0', 'contentType'), '');

        expect(typeColumn()).toBeInTheDocument();
        expect(onChange.mock.lastCall?.[0]).toEqual([
            { enabled: true, key: 'k', kind: 'text', value: '' },
        ]);
    });

    it('make a text field out of what is written in the empty last row', () => {
        const onChange = vi.fn();
        const container = draw(FIELDS, onChange);

        write(cell(container, 'ghost', 'key'), 'n');

        expect(onChange.mock.lastCall?.[0]).toEqual([
            ...FIELDS,
            { enabled: true, key: 'n', kind: 'text', value: '' },
        ]);
    });

    it('keep the file of this computer while the field is a text, and give it back', () => {
        const onChange = vi.fn();
        const local = { id: 'f1' };

        draw([{ enabled: true, key: 'k', kind: 'file', local, value: '' }], onChange);

        chooseKind(0, 'Text');

        expect(onChange.mock.lastCall?.[0]).toEqual([
            { enabled: true, key: 'k', kind: 'text', value: '' },
        ]);

        chooseKind(0, 'File');

        expect(onChange.mock.lastCall?.[0]).toEqual([
            { enabled: true, key: 'k', kind: 'file', local, value: '' },
        ]);
    });

    it('keep what was written as text while the field is a file, and the other way round', () => {
        const onChange = vi.fn();

        draw([{ enabled: true, key: 'k', kind: 'text', value: 'hello' }], onChange);

        chooseKind(0, 'File');

        expect(onChange.mock.lastCall?.[0]).toEqual([
            { enabled: true, key: 'k', kind: 'file', value: '' },
        ]);

        chooseKind(0, 'Text');

        expect(onChange.mock.lastCall?.[0]).toEqual([
            { enabled: true, key: 'k', kind: 'text', value: 'hello' },
        ]);
    });

    it('keep what a document said of each field when another one is removed', () => {
        const onChange = vi.fn();
        const documented: RequestFormField = {
            contentType: 'image/png',
            description: 'The picture of the profile',
            enabled: true,
            key: 'avatar',
            kind: 'file',
            meta: { type: 'string' },
            required: true,
            schema: '{"type":"string","format":"binary"}',
            value: '',
        };

        draw([documented, ...FIELDS], onChange);

        const [, remove] = screen.getAllByRole('button', { name: 'Remove entry' });

        if (remove === undefined) {
            throw new Error('no second entry');
        }

        fireEvent.click(remove);

        expect(onChange).toHaveBeenCalledWith([documented]);
    });

    it('lose no kind, type nor description through the bulk text', () => {
        const onChange = vi.fn();
        const kept: RequestFormField[] = [
            {
                contentType: 'image/png',
                description: 'face',
                enabled: true,
                key: 'photo',
                kind: 'file',
                value: 'files/a.png',
            },
            { contentType: 'a/b', enabled: true, key: 'doc', kind: 'text', value: 'x' },
        ];

        draw(kept, onChange);
        fireEvent.click(screen.getByRole('button', { name: 'Bulk edit' }));

        const text = screen.getByRole('textbox');

        fireEvent.change(text, { target: { value: 'doc:x' } });
        fireEvent.change(text, { target: { value: 'photo:files/b.png\ndoc:y\nmore:1' } });

        // No text writes a path into a file field: it keeps what it had.
        expect(onChange.mock.lastCall?.[0]).toEqual([
            kept[0],
            { ...kept[1], value: 'y' },
            { enabled: true, key: 'more', kind: 'text', value: '1' },
        ]);
    });
});
