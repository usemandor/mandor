import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DocProse } from '../src/index.js';

import { AppProviders } from './support/app-providers.js';

describe('a passage of markdown read inside a sheet', () => {
    it('is drawn in the layout of the sheet, with its marks and its links', () => {
        render(<DocProse value="Sale al **confirmar** un [pedido](https://example.test)." />, {
            wrapper: AppProviders,
        });

        expect(byPart('markdown')).toHaveAttribute('data-layout', 'sheet');
        expect(screen.getByText('confirmar').tagName).toBe('STRONG');
        expect(screen.getByRole('link', { name: 'pedido' })).toBeVisible();
    });
});
