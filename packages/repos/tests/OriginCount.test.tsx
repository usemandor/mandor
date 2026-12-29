import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { OriginCount } from '../src/components/panel/OriginCount.js';
import { Wrapper } from './support/conflict-fixtures.js';

describe('the count at the foot of the origins (OriginCount)', () => {
    it.each([
        [{ shown: 1, total: 1 }, 'Origins: 1'],
        [{ shown: 3, total: 3 }, 'Origins: 3'],
        [{ shown: 1, total: 3 }, '1 of 3 origins'],
    ])('says %j as «%s»', (numbers, words) => {
        render(<OriginCount {...numbers} />, { wrapper: Wrapper });

        expect(screen.getByRole('status').textContent).toBe(words);
    });
});
