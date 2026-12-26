import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ImportRefused } from '../../src/import/components/dialog/ImportRefused.js';
import { AppProviders } from '../support/providers.js';

afterEach(cleanup);

describe('why the last documents did not enter the list (ImportRefused)', () => {
    it('is said aloud, and takes no room when they did enter', () => {
        const { rerender } = render(<ImportRefused refused={null} />, { wrapper: AppProviders });

        expect(screen.queryByRole('status')).toBeNull();

        rerender(<ImportRefused refused={{ over: 2 * 1024 ** 3 }} />);

        expect(screen.getByRole('status')).toHaveTextContent(
            'Over 2 GB in total, the limit in Settings: add fewer at a time',
        );

        rerender(<ImportRefused refused={{ code: 'unknown' }} />);

        expect(screen.getByRole('status')).toHaveTextContent('Mandor could not complete');
    });
});
