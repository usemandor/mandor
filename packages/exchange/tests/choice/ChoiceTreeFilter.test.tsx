import { byPart } from '@mandor/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ALL, boxOf, renderTree, row, texts, typeFilter } from '../support/choice-tree-harness.js';

describe('the filter and the folds of a choice tree', () => {
    it('folds and opens every branch with one button, and keeps the title open', () => {
        renderTree();

        fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));

        expect(texts()).toEqual([
            'Everything',
            'queues',
            'shop',
            'orders',
            'place',
            'cancel',
            'health',
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));

        expect(texts()).toEqual(['Everything', 'queues', 'shop']);
    });

    it('filters by name, opening what holds a match, and the title speaks for what is left', () => {
        renderTree(['place']);

        typeFilter('place');

        expect(texts()).toEqual(['Everything', 'shop', 'orders', 'place']);
        expect(boxOf('Everything')).toHaveAttribute('aria-checked', 'true');
    });

    it('says nothing goes by that name, in place of the tree', () => {
        renderTree();

        typeFilter('zzz');

        expect(screen.getByText('Nothing by that name')).toBeVisible();
        expect(screen.queryByRole('tree')).toBeNull();
    });

    it('marks only what the filter leaves in sight', () => {
        renderTree();

        typeFilter('place');
        fireEvent.click(boxOf('shop'));
        typeFilter('');
        fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));

        expect(boxOf('place')).toHaveAttribute('aria-checked', 'false');
        expect(boxOf('cancel')).toHaveAttribute('aria-checked', 'true');
        expect(boxOf('health')).toHaveAttribute('aria-checked', 'true');
    });

    it('leaves the top line as it is when everything else folds at once', () => {
        renderTree();

        fireEvent.keyDown(row('Everything'), { key: 'ArrowLeft' });
        fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));

        expect(texts()).toEqual(['Everything']);
    });

    it('keeps what the owner puts first in the band above the tree', () => {
        renderTree(ALL, { withLeft: true });

        expect(byPart('sheet-bar')).toHaveTextContent('Format');
    });

    it('says it is reading, in place of the tree, while it waits for the nodes', () => {
        renderTree(ALL, { loading: true });

        expect(screen.getByText('Reading…')).toBeVisible();
        expect(screen.queryByRole('tree')).toBeNull();
    });
});
