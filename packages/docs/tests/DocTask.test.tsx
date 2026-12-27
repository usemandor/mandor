import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DocView } from '../src/index.js';
import { toggledTask } from '../src/lib/toggle-task.js';

import { AppProviders } from './support/app-providers.js';

const TASKS = '- [x] Probar\n- [ ] Publicar\n';

/** The box of a task of a doc (DocTask). */
describe('a task of a doc', () => {
    it('shows what the text says', () => {
        render(<DocView onTask={vi.fn()} value={TASKS} />, { wrapper: AppProviders });

        const [done, pending] = screen.getAllByRole('checkbox', { name: 'Task done' });

        expect(done).toBeChecked();
        expect(pending).not.toBeChecked();
    });

    /** The page does not keep the box: it asks for the task to be written, by its line. */
    it('asks for the task of its line to be ticked when its box is pressed', () => {
        const onTask = vi.fn();

        render(<DocView onTask={onTask} value={TASKS} />, { wrapper: AppProviders });
        fireEvent.click(screen.getAllByRole('checkbox', { name: 'Task done' })[1] ?? document.body);

        expect(onTask).toHaveBeenCalledWith(2);
    });

    /** What the page draws as a box and what a line of the text looks like are not the same. */
    it.each([
        ['an empty task in the middle', '- [ ] A\n- [ ]\n- [ ] B\n'],
        ['a fence of four ticks around one of three', '````md\n```\n- [ ] A\n````\n\n- [ ] B\n'],
        ['code by its indent', '    - [ ] A\n\ntexto\n\n- [ ] B\n'],
        ['a fence of tildes around one of ticks', '~~~\n```\n- [ ] A\n~~~\n\n- [ ] B\n'],
        ['a quoted list with gaps', '> - [ ] A\n>\n> - [ ] B\n'],
    ])('ticks the box the page shows after %s', (_case, doc) => {
        let written = doc;

        render(
            <DocView
                onTask={(line) => {
                    written = toggledTask(doc, line);
                }}
                value={doc}
            />,
            { wrapper: AppProviders },
        );
        fireEvent.click(screen.getAllByRole('checkbox').at(-1) ?? document.body);

        expect(written).toBe(doc.replace('[ ] B', '[x] B'));
    });

    it('takes no press where nothing around the page writes the doc', () => {
        render(<DocView value={TASKS} />, { wrapper: AppProviders });

        for (const box of screen.getAllByRole('checkbox', { name: 'Task done' })) {
            expect(box).toBeDisabled();
        }
    });
});
