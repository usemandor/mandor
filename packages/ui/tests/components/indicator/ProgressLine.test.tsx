import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ProgressLine } from '../../../src/index.js';

describe('the line of how far work has gone (ProgressLine)', () => {
    afterEach(cleanup);

    it('says how far, and takes the green only for work that gets done', () => {
        render(<ProgressLine label="1 of 2" tone="success" value={0.5} />);
        render(<ProgressLine label="Sending" value={0.2} />);

        expect(screen.getByRole('progressbar', { name: '1 of 2' })).toHaveAttribute(
            'data-tone',
            'success',
        );
        expect(screen.getByRole('progressbar', { name: 'Sending' })).not.toHaveAttribute(
            'data-tone',
        );
    });
});
