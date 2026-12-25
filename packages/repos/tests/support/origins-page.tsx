import { createLocalOrigin, createOrigin } from '@mandor/schema';
import { act, fireEvent, screen } from '@testing-library/react';

export const LOCAL = createLocalOrigin('Local');
export const TEAM = createOrigin({
    id: 'team',
    name: 'Team',
    url: 'https://github.com/team/api.git',
});
export const MIRROR = createOrigin({
    id: 'mirror',
    name: 'Mirror',
    url: 'https://gitlab.com/team/api.git',
});

/** Types over what the filter of the page says. */
export function filterBy(text: string): void {
    const field = screen.getByRole('searchbox', { name: 'Filter' });

    field.textContent = text;
    fireEvent.input(field);
}

/** Picks one of the states the page narrows by. */
export async function pickState(name: string): Promise<void> {
    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'State' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });
    await act(() => {
        fireEvent.click(screen.getByRole('option', { name }));

        return Promise.resolve();
    });
}

/** The names of the entries on screen, from the first to the last. */
export function entryNames(): (string | null)[] {
    return screen
        .queryAllByRole('listitem')
        .map((entry) => entry.querySelector('[data-part="entry-name"]')?.textContent ?? null);
}
