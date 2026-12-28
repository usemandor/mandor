import { useShellStore } from '@mandor/shell';
import { namedRefsIn, resolvedSchema } from '@mandor/validate';
import { useMemo } from 'react';

import { useModelSchemas } from './useModelSchemas.js';

/**
 * A schema as whatever judges or generates by it reads it: with the models it calls by name in
 * the open workspace inside. Models are asked for only once a schema calls one, and a schema
 * that calls none comes back as the very text it was. No schema reads as the empty one.
 */
export function useCalledSchema(written: string | undefined): string {
    const text = written ?? '';
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const calls = useMemo(() => namedRefsIn(text).length > 0, [text]);
    const models = useModelSchemas(calls ? workspaceId : null);

    return useMemo(() => resolvedSchema(text, models).text, [models, text]);
}
