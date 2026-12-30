import { MessagesProvider } from '@mandor/i18n';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RequestBodyChoices } from '../../../../src/renderer/features/requests/components/body/RequestBodyChoices.js';

afterEach(cleanup);

function draw(onChoose = vi.fn()): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <RequestBodyChoices onChoose={onChoose} />
        </MessagesProvider>,
    );
}

describe('the cards of the kinds a body can take', () => {
    it('are one for each kind, in the order of the picker, and none for no body', () => {
        draw();

        expect(
            within(screen.getByRole('group', { name: 'Body type' }))
                .getAllByRole('button')
                .map((card) => card.textContent),
        ).toEqual(['JSON', 'XML', 'Text', 'Form', 'URL-encoded', 'Binary file']);
    });

    it('make the body of the kind chosen', () => {
        const onChoose = vi.fn();

        draw(onChoose);
        fireEvent.click(screen.getByRole('button', { name: 'Form' }));

        expect(onChoose).toHaveBeenCalledExactlyOnceWith('form');
    });
});
