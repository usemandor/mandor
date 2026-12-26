import { cleanup, createEvent, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFilesDrop } from '../../src/hooks/useFilesDrop.js';
import { byPart } from '../../src/testing/by-part.js';

function Surface({ onDrop }: { onDrop?: ((files: File[]) => void) | undefined }) {
    const drop = useFilesDrop(onDrop);

    return (
        <div {...drop.handlers} data-dropping={drop.dropping ? '' : undefined} data-part="surface">
            <span data-part="inside">inside</span>
        </div>
    );
}

const file = new File(['{}'], 'api.json');
const dataTransfer = { types: ['Files'], files: [file] };

/** A drag leaving for another element: jsdom builds no drag event, so it is told by hand. */
function leave(surface: HTMLElement, into: HTMLElement): void {
    const event = createEvent.dragLeave(surface, { dataTransfer });

    Object.defineProperty(event, 'relatedTarget', { value: into });
    fireEvent(surface, event);
}

describe('a surface that takes files', () => {
    afterEach(() => {
        cleanup();
    });

    it('says the files are over it until they leave it, not when they move inside it', () => {
        render(<Surface onDrop={vi.fn()} />);
        const surface = byPart('surface');
        const inside = byPart('inside');

        fireEvent.dragOver(surface, { dataTransfer });
        leave(surface, inside);

        expect(surface.dataset['dropping']).toBe('');

        leave(surface, document.body);

        expect(surface.dataset['dropping']).toBeUndefined();
    });

    it('hands over the files dropped on it', () => {
        const onDrop = vi.fn();

        render(<Surface onDrop={onDrop} />);

        fireEvent.drop(byPart('surface'), { dataTransfer });

        expect(onDrop).toHaveBeenCalledWith([file]);
    });

    it('ignores what carries no files', () => {
        const onDrop = vi.fn();

        render(<Surface onDrop={onDrop} />);
        const surface = byPart('surface');
        const text = { types: ['text/plain'], files: [] };

        fireEvent.dragOver(surface, { dataTransfer: text });
        fireEvent.drop(surface, { dataTransfer: text });

        expect(surface.dataset['dropping']).toBeUndefined();
        expect(onDrop).not.toHaveBeenCalled();
    });

    it('takes nothing when nobody listens', () => {
        render(<Surface />);
        const surface = byPart('surface');

        fireEvent.dragOver(surface, { dataTransfer });

        expect(surface.dataset['dropping']).toBeUndefined();
    });
});
