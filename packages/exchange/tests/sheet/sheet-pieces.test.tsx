import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LineMark } from '../../src/sheet/components/list/LineMark.js';
import { SheetBar } from '../../src/sheet/components/list/SheetBar.js';
import { SheetList } from '../../src/sheet/components/list/SheetList.js';

describe('the pieces a sheet of exchange is made of', () => {
    it('draw a band above and a box under it', () => {
        render(
            <>
                <SheetBar>filter</SheetBar>
                <SheetList>rows</SheetList>
            </>,
        );

        expect(byPart('sheet-bar')).toHaveTextContent('filter');
        expect(byPart('sheet-list')).toHaveTextContent('rows');
    });

    it('keep the box of a line in a column of its own', () => {
        render(<LineMark>box</LineMark>);

        expect(screen.getByText('box')).toBeInTheDocument();
    });
});
