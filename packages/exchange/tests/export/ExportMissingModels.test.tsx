import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { allByPart, byPart } from '@mandor/ui/testing';

import { ExportMissingModels } from '../../src/export/components/dialog/ExportMissingModels.js';

import { AppProviders } from '../support/providers.js';

function missing(...names: string[]) {
    return names.map((name) => ({ name, callers: [{ path: ['Orders', 'add'] }] }));
}

describe('the warning of the models that do not exist', () => {
    it('names one alone', () => {
        render(<ExportMissingModels missing={missing('Zeta')} />, { wrapper: AppProviders });

        expect(byPart('export-missing-models')).toHaveTextContent('The model Zeta does not exist');
    });

    it('names three in one sentence and counts the rest', () => {
        render(<ExportMissingModels missing={missing('Zeta', 'Yota', 'Xi', 'Pi', 'Ro')} />, {
            wrapper: AppProviders,
        });

        expect(byPart('export-missing-models')).toHaveTextContent('Zeta, Yota, Xi, and 2 more.');
    });

    it('says nothing when every model is there', () => {
        render(<ExportMissingModels missing={[]} />, {
            wrapper: AppProviders,
        });

        expect(allByPart('export-missing-models')).toEqual([]);
    });
});
