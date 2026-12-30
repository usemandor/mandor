import { DescriptionContext } from '@mandor/shell';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { GivenDescription } from '../src/components/surface/GivenDescription.js';
import { AppProviders } from './support/app-providers.js';

const GIVEN = {
    label: 'About the model',
    modelKey: 'model:Order',
    onChange: () => undefined,
    value: 'An order of the shop',
};

afterEach(cleanup);

describe('the description another feature gives', () => {
    it('is drawn as the page of a doc', async () => {
        render(
            <DescriptionContext value={GIVEN}>
                <GivenDescription />
            </DescriptionContext>,
            { wrapper: AppProviders },
        );

        expect(await screen.findByText('An order of the shop')).toBeInTheDocument();
    });

    it('draws nothing where nobody gives one', () => {
        const { container } = render(<GivenDescription />, { wrapper: AppProviders });

        expect(container).not.toHaveTextContent('About the model');
        expect(screen.queryByRole('article')).toBeNull();
    });
});
