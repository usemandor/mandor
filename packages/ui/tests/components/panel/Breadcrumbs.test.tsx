import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Breadcrumbs } from '../../../src/components/panel/Breadcrumbs.js';

describe('breadcrumbs', () => {
    it('names the trail so a reader with a screen finds it', () => {
        render(<Breadcrumbs label="Ubicación" parts={['pagos', 'gateway']} />);

        expect(screen.getByRole('region', { name: 'Ubicación' })).toHaveAttribute(
            'data-part',
            'breadcrumbs',
        );
    });

    it('reads the parts in order, with chevrons between them the reader skips', () => {
        render(<Breadcrumbs label="Ubicación" parts={['pagos', 'puertas', 'gateway']} />);

        const nav = screen.getByRole('region', { name: 'Ubicación' });
        const separators = nav.querySelectorAll('[data-part="breadcrumbs-separator"]');

        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            'pagos',
            'puertas',
            'gateway',
        ]);
        expect(separators).toHaveLength(2);

        for (const separator of separators) {
            expect(separator.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
        }
    });

    it('names the last stretch as the current page, and only that one', () => {
        render(<Breadcrumbs label="Ubicación" parts={['pagos', 'gateway']} />);

        expect(screen.getByText('gateway')).toHaveAttribute('aria-current', 'page');
        expect(screen.getByText('pagos')).not.toHaveAttribute('aria-current');
    });

    it('draws the mark of what the trail ends in ahead of it, outside the list', () => {
        render(
            <Breadcrumbs label="Ubicación" parts={['pagos', 'gateway']}>
                <b>HTTP</b>
            </Breadcrumbs>,
        );

        const lead = screen.getByText('HTTP').parentElement;

        expect(lead).toHaveAttribute('data-part', 'breadcrumbs-lead');
        expect(screen.getByRole('list')).not.toContainElement(lead);
    });

    /** jsdom lays nothing out, so truncation is asserted on the class that does it. */
    it('truncates each stretch so a long trail never pushes the window out', () => {
        render(
            <Breadcrumbs
                label="Ubicación"
                parts={['pagos', 'puertas-de-muy-largo-recorrido-que-no-caben', 'gateway']}
            />,
        );

        const nav = screen.getByRole('region', { name: 'Ubicación' });
        const stretches = nav.querySelectorAll('span.truncate');

        expect(stretches).toHaveLength(3);
    });

    it('writes the last stretch in place when it is given a field, and no other', () => {
        const onValueChange = vi.fn();

        render(
            <Breadcrumbs
                field={{ label: 'Evento', onValueChange, value: 'chat:send' }}
                label="Ubicación"
                parts={['pagos', 'gateway']}
            />,
        );

        const field = screen.getByRole('textbox', { name: 'Evento' });

        expect(field).toHaveValue('chat:send');
        expect(field).toHaveAttribute('aria-current', 'page');
        expect(screen.getAllByRole('textbox')).toHaveLength(1);
        expect(screen.getByText('pagos')).toBeVisible();
        expect(screen.queryByText('gateway')).toBeNull();

        fireEvent.change(field, { target: { value: 'chat:receive' } });

        expect(onValueChange).toHaveBeenCalledExactlyOnceWith('chat:receive');
    });

    /** An empty field says what stands in for it, never the text of the stretch it replaced. */
    it('shows in an empty field what it was given to say', () => {
        render(
            <Breadcrumbs
                field={{
                    label: 'Evento',
                    onValueChange: vi.fn(),
                    placeholder: 'Saludo',
                    value: '',
                }}
                label="Ubicación"
                parts={['pagos', 'Saludo']}
            />,
        );

        expect(screen.getByRole('textbox', { name: 'Evento' })).toHaveAttribute(
            'placeholder',
            'Saludo',
        );
    });

    it('keeps the field of something filed nowhere yet, as the whole trail', () => {
        render(
            <Breadcrumbs
                field={{ label: 'Evento', onValueChange: vi.fn(), value: '' }}
                label="Ubicación"
                parts={[]}
            />,
        );

        expect(screen.getByRole('textbox', { name: 'Evento' })).toBeVisible();
        expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });

    it('draws no field and keeps the text of the last stretch without one', () => {
        render(<Breadcrumbs label="Ubicación" parts={['pagos', 'gateway']} />);

        expect(screen.queryByRole('textbox')).toBeNull();
        expect(screen.getByText('gateway')).toBeVisible();
    });
});
