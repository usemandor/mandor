import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    DescriptionContext,
    useGivenDescription,
} from '../../src/description/description-context.js';

function Value() {
    return <output>{useGivenDescription()?.value ?? 'none'}</output>;
}

afterEach(cleanup);

describe('the description a feature gives to whoever writes markdown', () => {
    it('reaches what is written inside, and nothing reaches what is outside', () => {
        const given = { label: 'About', modelKey: 'k', onChange: () => undefined, value: 'text' };

        render(
            <>
                <DescriptionContext value={given}>
                    <Value />
                </DescriptionContext>
                <Value />
            </>,
        );

        expect(screen.getAllByRole('status').map((each) => each.textContent)).toEqual([
            'text',
            'none',
        ]);
    });
});
