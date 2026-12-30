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
 * Several schemas as whatever judges by them reads them, each with the models it calls by name in
 * the open workspace inside. Models are asked for only once one of them calls one. The list is
 * compared by identity: whoever asks keeps it while its texts are the same.
 */
export function useCalledSchemas(texts: readonly string[]): CalledSchema[] {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const calls = useMemo(() => texts.some((text) => namedRefsIn(text).length > 0), [texts]);
    const asked = calls ? workspaceId : null;
    const models = useModelSchemas(asked);
    const reading = useStore(modelsStore, (state) => readingOf(state, asked));

    return useMemo(
        () => texts.map((text) => CALLED[reading](text, models)),
        [models, reading, texts],
    );
}
