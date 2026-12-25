import { createLocalOrigin } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { WorkspaceCount } from '../src/components/panel/WorkspaceCount.js';
import { PageProviders } from './support/workspaces-page.js';

const LOCAL = createLocalOrigin('Local');

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([LOCAL]);
});

describe('the count at the foot of the workspaces (WorkspaceCount)', () => {
    it.each([
        [{ shown: 1, total: 1 }, '1 workspace in Local'],
        [{ shown: 3, total: 3 }, '3 workspaces in Local'],
        [{ shown: 1, total: 3 }, '1 of 3 workspaces in Local'],
    ])('says %j as «%s»', (numbers, words) => {
        shellStore.setState({ activeOriginId: LOCAL.id });
        render(<WorkspaceCount {...numbers} />, { wrapper: PageProviders });

        expect(screen.getByRole('status').textContent).toBe(words);
    });

    it('says nothing while no origin is open: there is no place to name', () => {
        render(<WorkspaceCount shown={1} total={1} />, { wrapper: PageProviders });

        expect(screen.queryByRole('status')).toBeNull();
    });
});
