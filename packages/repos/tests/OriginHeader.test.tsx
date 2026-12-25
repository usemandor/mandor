import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { OriginHeader } from '../src/components/panel/OriginHeader.js';
import { Wrapper } from './support/conflict-fixtures.js';

describe('the head of the origins page (OriginHeader)', () => {
    it('names the page, wears its mark and adds an origin', () => {
        const onAdd = vi.fn();

        render(<OriginHeader onAdd={onAdd} />, { wrapper: Wrapper });
        fireEvent.click(screen.getByRole('button', { name: 'Add origins' }));

        expect(screen.getByRole('heading', { level: 1, name: 'Origins' })).toBeVisible();
        expect(byPart('page-icon')).not.toBeEmptyDOMElement();
        expect(onAdd).toHaveBeenCalledTimes(1);
    });
});
