import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TitleInput } from '../../../src/components/input/TitleInput.js';

function draw(answer: () => Promise<void> = () => Promise.resolve()) {
    const onCommit = vi.fn(answer);

    render(<TitleInput label="Name" onCommit={onCommit} value="Order created" />);

    return { field: screen.getByRole('textbox', { name: 'Name' }), onCommit };
}

function write(field: HTMLElement, value: string): void {
    fireEvent.change(field, { target: { value } });
}

async function leave(field: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.blur(field);
        await Promise.resolve();
    });
}

afterEach(cleanup);

describe('TitleInput', () => {
    it('saves once on Enter and then leaving', async () => {
        const { field, onCommit } = draw();

        write(field, '  Order paid ');
        fireEvent.keyDown(field, { key: 'Enter' });
        await leave(field);

        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(onCommit).toHaveBeenCalledWith('Order paid');
    });

    it('saves on leaving', async () => {
        const { field, onCommit } = draw();

        write(field, 'Order paid');
        await leave(field);

        expect(onCommit).toHaveBeenCalledWith('Order paid');
    });

    it('keeps what was written while the name was being saved', async () => {
        const saved = Promise.withResolvers<undefined>();
        const { field } = draw(() => saved.promise);

        write(field, 'Order paid');
        fireEvent.keyDown(field, { key: 'Enter' });
        write(field, 'Order paid twice');
        await act(async () => {
            saved.resolve(undefined);
            await saved.promise;
        });

        expect(field).toHaveValue('Order paid twice');
    });

    it('asks once for a name written while the one before was being saved', async () => {
        const first = Promise.withResolvers<undefined>();
        const second = Promise.withResolvers<undefined>();
        const answers = [first.promise, second.promise];
        const { field, onCommit } = draw(() => answers.shift() ?? Promise.resolve());

        write(field, 'Order paid');
        fireEvent.keyDown(field, { key: 'Enter' });
        write(field, 'Order paid twice');
        fireEvent.keyDown(field, { key: 'Enter' });
        await act(async () => {
            first.resolve(undefined);
            await first.promise;
        });
        await leave(field);

        expect(onCommit.mock.calls).toEqual([['Order paid'], ['Order paid twice']]);
    });

    it('brings the name back on Escape', async () => {
        const { field, onCommit } = draw();

        write(field, 'Order paid');
        fireEvent.keyDown(field, { key: 'Escape' });
        await leave(field);

        expect(field).toHaveValue('Order created');
        expect(onCommit).not.toHaveBeenCalled();
    });

    it('keeps no empty name and saves none that did not change', async () => {
        const { field, onCommit } = draw();

        write(field, '   ');
        await leave(field);

        expect(field).toHaveValue('Order created');

        await leave(field);

        expect(onCommit).not.toHaveBeenCalled();
    });
});
