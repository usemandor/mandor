import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSchemaTab } from '../../../../../src/renderer/features/requests/hooks/useSchemaTab.js';
import { AppProviders } from '../../../support/app-providers.js';

afterEach(cleanup);

function tabFor(body: string, onSchema: (text: string) => void, schema?: string) {
    return renderHook(() => useSchemaTab('owner', { body, onSchema, schema }), {
        wrapper: AppProviders,
    }).result;
}

describe('what the Schema tab of an answer needs, whoever owns the answer (useSchemaTab)', () => {
    it('writes a schema from the expected body', () => {
        const onSchema = vi.fn<(text: string) => void>();
        const result = tabFor('{"id":1}', onSchema);

        act(() => {
            result.current.onGenerate();
        });

        expect(onSchema).toHaveBeenCalledWith(expect.stringContaining('"number"'));
        expect(result.current.text).toBeUndefined();
    });

    it('writes none from a body that is not JSON', () => {
        const onSchema = vi.fn<(text: string) => void>();
        const result = tabFor('plain words', onSchema);

        act(() => {
            result.current.onGenerate();
        });

        expect(onSchema).not.toHaveBeenCalled();
    });
});
