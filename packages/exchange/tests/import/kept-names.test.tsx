import { MessagesProvider } from '@mandor/i18n';
import type { Degradation, PartName } from '@mandor/interop-core';
import { TooltipProvider } from '@mandor/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DocumentNotes } from '../../src/import/components/list/DocumentNotes.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';
import { keptNames } from '../../src/import/lib/kept-names.js';
import { importRow } from '../support/import-rows.js';

const PARTS: PartName[] = [
    { part: 'name' },
    { part: 'description' },
    { part: 'environment' },
    { part: 'url' },
    { part: 'query', detail: 'limit' },
    { part: 'response', detail: '200' },
];

describe('the parts an update leaves as the person has them', () => {
    it('are named after the request they are of', () => {
        expect(keptNames([{ name: 'List', parts: PARTS }], ({ part }) => part)).toBe(
            'List: name, description, environment, url, query, response',
        );
    });

    it('are said in the language of the window, never by a key of a file', async () => {
        const notes: Degradation[] = [
            { code: 'keptAsYours', values: {}, kept: [{ parts: PARTS }] },
        ];

        importRowsStore.setState({ byId: { a: importRow('Pedidos', { notes }) } });
        render(
            <MessagesProvider preferences={{ language: 'es' }}>
                <TooltipProvider>
                    <DocumentNotes id="a" />
                </TooltipProvider>
            </MessagesProvider>,
        );
        fireEvent.click(screen.getByRole('button', { name: '1 aviso' }));

        expect(
            await screen.findByText(
                'nombre, descripción, entorno, URL, query limit, respuesta 200',
            ),
        ).toBeVisible();
    });
});
