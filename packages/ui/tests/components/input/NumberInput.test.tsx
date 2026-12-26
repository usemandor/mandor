import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NumberInput } from '../../../src/index.js';

describe('the NumberInput primitive', () => {
    it('shows the count it is given and hands back each whole one typed', () => {
        const onNumber = vi.fn();

        render(<NumberInput label="Intentos" onNumber={onNumber} value={3} />);

        const field = screen.getByRole('textbox', { name: 'Intentos' });

        expect(field).toHaveTextContent('3');

        fireEvent.input(field, { target: { textContent: '12' } });

        expect(onNumber).toHaveBeenCalledWith(12);
        expect(field).toBeValid();
    });

    it('keeps a half-written count on the line, says it is not one and tells nobody', () => {
        const onNumber = vi.fn();

        render(<NumberInput label="Espera" min={1} onNumber={onNumber} unit="ms" value={500} />);

        const field = screen.getByRole('textbox', { name: 'Espera' });

        fireEvent.input(field, { target: { textContent: 'pronto' } });

        expect(field).toBeInvalid();

        fireEvent.input(field, { target: { textContent: '0' } });

        expect(field).toBeInvalid();
        expect(onNumber).not.toHaveBeenCalled();
    });

    it('tells nobody of a count that is already the one it holds', () => {
        const onNumber = vi.fn();

        render(<NumberInput label="Intentos" onNumber={onNumber} value={3} />);

        const field = screen.getByRole('textbox', { name: 'Intentos' });

        fireEvent.focus(field);
        fireEvent.blur(field);

        expect(onNumber).not.toHaveBeenCalled();
    });

    it('lets go of what was typed once the field is left', () => {
        const onNumber = vi.fn();
        const { rerender } = render(
            <NumberInput label="Intentos" onNumber={onNumber} value={30} />,
        );
        const field = screen.getByRole('textbox', { name: 'Intentos' });

        fireEvent.focus(field);
        fireEvent.input(field, { target: { textContent: '50' } });
        rerender(<NumberInput label="Intentos" onNumber={onNumber} value={50} />);
        fireEvent.blur(field);
        rerender(<NumberInput label="Intentos" onNumber={onNumber} value={30} />);

        expect(field).toHaveTextContent('30');

        onNumber.mockClear();
        fireEvent.focus(field);
        fireEvent.blur(field);

        expect(onNumber).not.toHaveBeenCalled();
    });

    it('lets go of what was typed when the value changes from outside', () => {
        const onNumber = vi.fn();
        const { rerender } = render(
            <NumberInput label="Intentos" onNumber={onNumber} value={30} />,
        );
        const field = screen.getByRole('textbox', { name: 'Intentos' });

        fireEvent.input(field, { target: { textContent: '50' } });
        rerender(<NumberInput label="Intentos" onNumber={onNumber} value={50} />);
        rerender(<NumberInput label="Intentos" onNumber={onNumber} value={30} />);

        expect(field).toHaveTextContent('30');
    });

    it('hands nothing back over a count that arrived while the focus sat in the field', () => {
        const onNumber = vi.fn();
        const { rerender } = render(<NumberInput label="Intentos" onNumber={onNumber} value={5} />);
        const field = screen.getByRole('textbox', { name: 'Intentos' });

        fireEvent.focus(field);
        rerender(<NumberInput label="Intentos" onNumber={onNumber} value={9} />);

        expect(field).toHaveTextContent('9');

        fireEvent.blur(field);

        expect(onNumber).not.toHaveBeenCalled();
    });

    /** 1 and 15 are not counts this field takes, and 150 is: each key builds on the last. */
    it('lets a count be typed through what it is not yet, and drops the half on leaving', () => {
        const onNumber = vi.fn();

        render(<NumberInput label="Espera" min={100} onNumber={onNumber} value={500} />);

        const field = screen.getByRole('textbox', { name: 'Espera' });

        fireEvent.focus(field);
        fireEvent.input(field, { target: { textContent: '1' } });
        fireEvent.input(field, { target: { textContent: '15' } });
        fireEvent.input(field, { target: { textContent: '150' } });

        expect(field).toHaveTextContent('150');
        expect(onNumber).toHaveBeenCalledExactlyOnceWith(150);

        fireEvent.input(field, { target: { textContent: '15' } });
        fireEvent.blur(field);

        expect(field).toHaveTextContent('500');
        expect(field).toBeValid();
        expect(onNumber).toHaveBeenCalledTimes(1);
    });

    it('stays at the ceiling when the count goes past it, and hands back the ceiling', () => {
        const onNumber = vi.fn();
        const onLeave = vi.fn();
        const { rerender } = render(
            <NumberInput
                label="Intentos"
                max={100}
                onLeave={onLeave}
                onNumber={onNumber}
                value={5}
            />,
        );
        const field = screen.getByRole('textbox', { name: 'Intentos' });

        fireEvent.focus(field);
        fireEvent.input(field, { target: { textContent: '200' } });

        expect(onNumber).toHaveBeenCalledExactlyOnceWith(100);
        expect(field).toBeValid();

        rerender(
            <NumberInput
                label="Intentos"
                max={100}
                onLeave={onLeave}
                onNumber={onNumber}
                value={100}
            />,
        );
        fireEvent.blur(field);

        expect(field).toHaveTextContent('100');
        expect(onLeave).toHaveBeenCalledTimes(1);
    });
});
