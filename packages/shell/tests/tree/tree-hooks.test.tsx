import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTreeMoveKeys } from '../../src/tree/useTreeMoveKeys.js';
import { useTreeRenameKey } from '../../src/tree/useTreeRenameKey.js';
import { useTreeRowDrag } from '../../src/tree/useTreeRowDrag.js';

import { TWO_FOLDERS, type Node } from './two-folders.js';

const place = vi.fn();
const rename = vi.fn();

/** One line of a tree with its keys, and the same line as something to take. */
function Row({ node }: { node: Node }) {
    const around = useRef<HTMLDivElement>(null);
    const [element, setElement] = useState<HTMLElement | null>(null);

    useTreeRenameKey(around, rename);
    useTreeMoveKeys(around, { nodes: () => TWO_FOLDERS, place });
    useTreeRowDrag(element, {
        tree: 'docs',
        level: 1,
        mode: 'standard',
        node,
        nodes: () => TWO_FOLDERS,
        taken: () => [node.path],
        place,
    });

    return (
        <div ref={around}>
            <div data-path={node.path} ref={setElement}>
                <div role="treeitem">{node.path}</div>
            </div>
        </div>
    );
}

const DATA_TRANSFER = {
    getData: () => '',
    setData: () => undefined,
    setDragImage: () => undefined,
};

/** The box of the line, which is what is taken. */
function heldLine(): HTMLElement {
    const row = screen.getByRole('treeitem').parentElement;

    if (row === null) {
        throw new Error('The line stands alone');
    }

    return row;
}

async function gesture(steps: () => void): Promise<void> {
    await act(async () => {
        steps();
        await new Promise((resolve) => requestAnimationFrame(resolve));
    });
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('the keys and the drag of a tree', () => {
    it('renames the focused line on F2 and moves it with Alt and an arrow', () => {
        render(<Row node={{ path: 'readme.md' }} />);

        const line = screen.getByRole('treeitem');

        fireEvent.keyDown(line, { code: 'F2', key: 'F2' });
        fireEvent.keyDown(line, { altKey: true, code: 'ArrowUp', key: 'ArrowUp' });

        expect(rename).toHaveBeenCalledWith('readme.md');
        expect(place).toHaveBeenCalledWith(TWO_FOLDERS[2], { parent: '', before: 'api' });
    });

    /** What is carried out of one tree is nothing to another: the drag says which it is of. */
    it('tags what it carries with its tree', async () => {
        const carried: unknown[] = [];
        const stop = monitorForElements({
            onGenerateDragPreview: ({ source }) => {
                carried.push(source.data);
            },
        });

        render(<Row node={{ path: 'readme.md' }} />);

        const row = heldLine();

        await gesture(() => {
            fireEvent.dragStart(row, { dataTransfer: DATA_TRANSFER });
        });
        await gesture(() => {
            fireEvent.dragEnd(row, { dataTransfer: DATA_TRANSFER });
        });
        stop();

        expect(carried).toEqual([{ tree: 'docs', paths: ['readme.md'] }]);
    });
});
