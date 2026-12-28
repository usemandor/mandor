import { useShellStore } from '@mandor/shell';
import { namedRefsIn, resolvedSchema, type ResolvedSchema } from '@mandor/validate';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { withoutModels } from '../lib/without-models.js';
import { modelsStore } from '../models-store.js';
import type { ModelsSlice } from '../models.slice.js';
import { useModelSchemas } from './useModelSchemas.js';

export type CalledSchema = ResolvedSchema & {
    /** Every model the schema calls was judged by: only then can a value be said to keep it. */
    whole: boolean;
};

/** Where the read of the models a schema calls stands. */
type Reading = 'ready' | 'reading' | 'failed';

/** While the models are read there is nothing to judge by, and nothing to report either. */
const WAITING: CalledSchema = { text: '', unchecked: [], whole: false };

function judgedBy(resolved: ResolvedSchema): CalledSchema {
    return { ...resolved, whole: resolved.unchecked.length === 0 };
}

const CALLED: Record<Reading, (text: string, models: ReadonlyMap<string, string>) => CalledSchema> =
    {
        ready: (text, models) => judgedBy(resolvedSchema(text, models)),
        reading: () => WAITING,
        failed: (text) => judgedBy(withoutModels(text)),
    };

function readingOf(store: ModelsSlice, workspaceId: string | null): Reading {
    if (workspaceId === null) {
        return 'ready';
    }

    if (store.schemasOf !== workspaceId) {
        return 'reading';
    }

    if (store.schemas !== null) {
        return 'ready';
    }

    return store.schemasFailed ? 'failed' : 'reading';
}

/**
 * A schema as whatever judges or generates by it reads it: with the models it calls by name in
 * the open workspace inside. Models are asked for only once a schema calls one, and a schema
 * that calls none comes back as the very text it was. No schema reads as the empty one.
 */
export function useCalledSchema(written: string | undefined): CalledSchema {
    const text = written ?? '';
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const calls = useMemo(() => namedRefsIn(text).length > 0, [text]);
    const asked = calls ? workspaceId : null;
    const models = useModelSchemas(asked);
    const reading = useStore(modelsStore, (state) => readingOf(state, asked));

    return useMemo(() => CALLED[reading](text, models), [models, reading, text]);
}
