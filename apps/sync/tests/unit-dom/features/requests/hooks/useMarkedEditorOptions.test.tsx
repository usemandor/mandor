import { schemaLintOf } from '@mandor/ui';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useMarkedEditorOptions } from '../../../../../src/renderer/features/requests/hooks/useMarkedEditorOptions.js';
import { AppProviders } from '../../../support/app-providers.js';

afterEach(cleanup);

describe('what the editor of something that is sent asks of its text (useMarkedEditorOptions)', () => {
    it('keeps the same options while nothing changes, so the editor is not built again', () => {
        const lint = schemaLintOf(undefined);
        const onVariablesChange = vi.fn();
        const { result, rerender } = renderHook(
            () => useMarkedEditorOptions(lint, undefined, onVariablesChange),
            { wrapper: AppProviders },
        );
        const first = result.current.options;

        rerender();

        expect(result.current.options).toBe(first);
        expect(first).toMatchObject({ schemaLint: lint, wordWrap: 'on' });
    });
});
