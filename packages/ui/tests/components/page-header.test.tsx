import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { byPart } from '../../src/testing/by-part.js';

import { PageActions, PageDescription, PageHeader, PageTitle } from '../../src/index.js';

describe('the head of a page', () => {
    it('names the page with its title, under the id the page labels itself by', () => {
        render(
            <section aria-labelledby="page-heading">
                <PageHeader>
                    <PageTitle id="page-heading">Orígenes</PageTitle>
                    <PageDescription>Dónde vive tu trabajo.</PageDescription>
                    <PageActions>
                        <button type="button">Añadir</button>
                    </PageActions>
                </PageHeader>
            </section>,
        );

        expect(screen.getByRole('region', { name: 'Orígenes' })).toBeVisible();
        expect(screen.getByRole('heading', { level: 1, name: 'Orígenes' })).toBeVisible();
    });

    it('keeps the sentence and the actions as parts of the header', () => {
        render(
            <PageHeader>
                <PageTitle id="page-heading">Workspaces</PageTitle>
                <PageDescription>The projects in Local.</PageDescription>
                <PageActions>
                    <button type="button">New workspace</button>
                </PageActions>
            </PageHeader>,
        );

        const header = byPart('page-header');

        expect(byPart('page-description', header)).toHaveTextContent('The projects in Local.');
        expect(byPart('page-actions', header)).toContainElement(
            screen.getByRole('button', { name: 'New workspace' }),
        );
    });
});
