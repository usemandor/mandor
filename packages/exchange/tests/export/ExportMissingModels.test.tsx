import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { allByPart, byPart } from '@mandor/ui/testing';

import { ExportMissingModels } from '../../src/export/components/dialog/ExportMissingModels.js';

import { AppProviders } from '../support/providers.js';

function calling(...names: string[]) {
    return names.map((name) => ({ path: ['Orders', name] }));
}

describe('the warning of the models that do not exist', () => {
    it('names each caller once, and counts the ones past the third', () => {
        const callers = calling('add', 'add', 'edit', 'list', 'drop', 'find');

        render(<ExportMissingModels missing={[{ name: 'Zeta', callers }]} />, {
            wrapper: AppProviders,
        });

        const warning = byPart('export-missing-models');

        expect(warning).toHaveTextContent('which add, edit, list +2 calls.');
        expect(warning).not.toHaveTextContent('Other missing models');
    });

    it('says nothing when every model is there', () => {
        render(<ExportMissingModels missing={[]} />, {
            wrapper: AppProviders,
        });

        expect(allByPart('export-missing-models')).toEqual([]);
    });
});
