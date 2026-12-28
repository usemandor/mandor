import type { KeyValueLine } from '@mandor/env';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useExpectedColumns } from '../../../../../src/renderer/features/requests/hooks/useExpectedColumns.js';

afterEach(cleanup);

const BARE: KeyValueLine = { disabled: false, id: '0', name: 'x-a', value: '1' };

describe('the columns of the headers an example declares (useExpectedColumns)', () => {
    it('shows a column once a row says something in it', () => {
        const { result } = renderHook(() =>
            useExpectedColumns([{ ...BARE, description: 'How many' }], 'headers'),
        );

        expect(result.current.columns).toEqual({ description: true, schema: false, value: true });
    });

    it('lets what was picked by hand rule over what the rows say', () => {
        const { result } = renderHook(() => useExpectedColumns([BARE], 'headers'));

        act(() => {
            result.current.onColumnsChange({ description: false, schema: true, value: true });
        });

        expect(result.current.columns.schema).toBe(true);
    });
});
