import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import type { FileChoices } from '../src/lib/file-choices.js';
import { fileChoices } from './support/file-choices.js';
import { at, mount } from './support/key-value.js';

afterEach(cleanup);

const COLUMNS = { description: false, value: true };

const UPLOAD: KeyValueLine = {
    disabled: false,
    id: '0',
    kind: 'file',
    name: 'upload',
    value: 'files/0a1b2c3d4e5f/report.csv',
};

const PHOTO = { id: 'f1' };
const HERE = new Map([['f1', 'photo.png']]);
const BLANK: KeyValueLine = { disabled: false, id: '0', kind: 'file', name: 'upload', value: '' };

type Changed = (lines: readonly KeyValueLine[]) => void;

function draw(files: FileChoices, lines: KeyValueLine[] = [UPLOAD], changed?: Changed): void {
    mount(changed, { columns: COLUMNS, files, lines, multipart: true, variables: false });
}

function lastOf(changed: ReturnType<typeof vi.fn<Changed>>): readonly KeyValueLine[] {
    return changed.mock.lastCall?.[0] ?? [];
}

function press(name: string): void {
    fireEvent.click(screen.getByRole('button', { name }));
}

/** A KeyValueFileCell is a FileField. */
describe('the value of a part that is a file', () => {
    it('asks to choose one while none is chosen on this computer', () => {
        draw(fileChoices(), [{ ...BLANK, local: PHOTO }]);

        expect(screen.getByRole('button', { name: 'Elegir archivo' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Quitar el archivo' })).toBeNull();
    });

    it('shows the name of the file and never where it is', () => {
        draw(fileChoices());

        expect(screen.getByRole('button', { name: 'report.csv' })).toBeVisible();
        expect(document.body).not.toHaveTextContent('0a1b2c3d4e5f');
    });

    it('gives each file chosen a row of the same key, in place', async () => {
        const changed = vi.fn<Changed>();
        const files = fileChoices({
            pick: vi.fn(() => Promise.resolve([PHOTO, { id: 'f2' }])),
        });

        draw(
            files,
            [BLANK, { disabled: false, id: '1', kind: 'text', name: 'note', value: 'x' }],
            changed,
        );
        press('Elegir archivo');

        await waitFor(() => {
            expect(changed).toHaveBeenCalled();
        });

        expect(files.pick).toHaveBeenCalledWith(true, undefined);
        expect(lastOf(changed)).toMatchObject([
            { local: PHOTO, name: 'upload', value: '' },
            { kind: 'file', local: { id: 'f2' }, name: 'upload', value: '' },
            { name: 'note', value: 'x' },
        ]);
    });

    it('chooses again for the field that has a file', () => {
        const files = fileChoices({ chosen: HERE });

        draw(files, [{ ...BLANK, local: PHOTO }]);
        press('photo.png');

        expect(files.pick).toHaveBeenCalledWith(true, 'f1');
    });

    it('writes over what the rows say when the dialog closes, not when it opened', async () => {
        const changed = vi.fn<Changed>();
        let answer: (chosen: readonly (typeof PHOTO)[]) => void = () => undefined;
        const files = fileChoices({
            pick: vi.fn(
                () =>
                    new Promise<readonly (typeof PHOTO)[]>((resolve) => {
                        answer = resolve;
                    }),
            ),
        });

        draw(files, [BLANK], changed);
        press('Elegir archivo');
        fireEvent.click(at(screen.getAllByRole('checkbox'), 0));

        await act(async () => {
            answer([PHOTO]);
            await Promise.resolve();
        });

        expect(lastOf(changed)).toMatchObject([{ disabled: true, local: PHOTO }]);
    });

    it('says a file is not where it was, and keeps its name', () => {
        draw(fileChoices({ absent: new Set(['f1']), chosen: HERE }), [{ ...BLANK, local: PHOTO }]);

        expect(screen.getByRole('button', { name: 'No está en este equipo' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'photo.png' })).toBeVisible();
    });

    it('takes the file out, and the field keeps its id', () => {
        const changed = vi.fn<Changed>();
        const files = fileChoices({ chosen: HERE });

        draw(files, [{ ...BLANK, local: PHOTO }], changed);
        press('Quitar el archivo');

        expect(files.forget).toHaveBeenCalledWith('f1');
        expect(lastOf(changed)).toMatchObject([{ local: PHOTO, value: '' }]);
    });
});
