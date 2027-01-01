import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { UserProperties } from '../../../src/renderer/editor/UserProperties.js';
import { AppProviders } from '../support/app-providers.js';

describe('the pairs MQTT 5 carries (UserProperties)', () => {
    it('lists each one in a table under its name', () => {
        render(
            <AppProviders>
                <UserProperties
                    onChange={() => undefined}
                    properties={[{ enabled: true, key: 'tenant', value: 'one' }]}
                />
            </AppProviders>,
        );

        expect(screen.getByText('User properties')).toBeVisible();
        expect(screen.getByRole('table')).toHaveTextContent('tenant');
    });
});
