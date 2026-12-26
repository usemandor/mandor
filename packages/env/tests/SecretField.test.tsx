import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SecretField } from '../src/components/field/SecretField.js';

describe('a secret value on screen (SecretField)', () => {
    it('hides it again once the focus walks away from the field', () => {
        render(
            <MessagesProvider preferences={{ language: 'en' }}>
                <TooltipProvider>
                    <SecretField label="Value" value="sk-live-123" />
                    <button type="button">elsewhere</button>
                </TooltipProvider>
            </MessagesProvider>,
        );

        const eye = screen.getByRole('button', { name: 'Reveal value' });

        act(() => {
            eye.focus();
        });
        fireEvent.click(eye);

        expect(screen.getByLabelText('Value')).toHaveTextContent('sk-live-123');

        fireEvent.focusOut(eye, {
            relatedTarget: screen.getByRole('button', { name: 'elsewhere' }),
        });

        expect(screen.getByLabelText('Value')).not.toHaveTextContent('sk-live-123');
    });
});
