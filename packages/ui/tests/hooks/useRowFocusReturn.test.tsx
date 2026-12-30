import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { useRowFocusReturn } from '../../src/hooks/useRowFocusReturn.js';

type RowsProps = { after: readonly string[]; onClose?: () => void };

function Field({ onClose }: { onClose: () => void }) {
    const { forget, keep } = useRowFocusReturn();

    return (
        <input
            aria-label="Name"
            autoFocus
            onBlur={() => {
                forget();
                onClose();
            }}
            onKeyDown={(event) => {
                keep(event.currentTarget);
                onClose();
            }}
        />
    );
}

/** Three lines, the second with its field open; closing it leaves the lines of `after`. */
function Rows({ after, onClose }: RowsProps) {
    const [open, setOpen] = useState(true);
    const names = open ? ['one', 'two', 'three'] : after;

    return (
        <>
            <button type="button">Tab</button>
            <div role="tree">
                {names.map((name) => (
                    <div
                        aria-label={name}
                        aria-selected={false}
                        key={name}
                        role="treeitem"
                        tabIndex={-1}
                    >
                        {open && name === 'two' && (
                            <Field
                                onClose={() => {
                                    setOpen(false);
                                    onClose?.();
                                }}
                            />
                        )}
                    </div>
                ))}
            </div>
        </>
    );
}

function closeByKey(): void {
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: 'Enter' });
}

describe('the focus after a key closes the field of a row', () => {
    it('goes back to the row', () => {
        render(<Rows after={['one', 'two', 'three']} />);
        closeByKey();

        expect(screen.getByRole('treeitem', { name: 'two' })).toHaveFocus();
    });

    /** A row whose id is its name is another row once renamed. */
    it('goes to the line in its place when the row is another', () => {
        render(<Rows after={['one', 'renamed', 'three']} />);
        closeByKey();

        expect(screen.getByRole('treeitem', { name: 'renamed' })).toHaveFocus();
    });

    it('goes to the last line when the row was the last and is gone', () => {
        render(<Rows after={['one']} />);
        closeByKey();

        expect(screen.getByRole('treeitem', { name: 'one' })).toHaveFocus();
    });

    it('stays with what the closing focused', () => {
        render(
            <Rows
                after={['one', 'two', 'three']}
                onClose={() => {
                    screen.getByRole('button', { name: 'Tab' }).focus();
                }}
            />,
        );
        closeByKey();

        expect(screen.getByRole('button', { name: 'Tab' })).toHaveFocus();
    });

    it('is left alone when the field was left without a key', () => {
        render(<Rows after={['one', 'two', 'three']} />);
        fireEvent.blur(screen.getByRole('textbox', { name: 'Name' }));

        expect(screen.getByRole('treeitem', { name: 'two' })).not.toHaveFocus();
    });
});
