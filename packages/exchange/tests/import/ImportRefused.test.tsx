import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ImportRefused } from '../../src/import/components/dialog/ImportRefused.js';
import { AppProviders } from '../support/providers.js';

afterEach(cleanup);

describe('why the last documents did not enter the list (ImportRefused)', () => {
    it('is said aloud, and takes no room when they did enter', () => {
        const { rerender } = render(<ImportRefused code={null} />, { wrapper: AppProviders });

        expect(screen.queryByRole('status')).toBeNull();

        rerender(<ImportRefused code="import-too-large" />);

        expect(screen.getByRole('status')).toHaveTextContent('Over 1 GB in total');
    });
});
