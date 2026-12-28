import { useShellStore } from '@mandor/shell';
import { useRemembered } from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { modelFields, type FieldRow } from '../lib/model-fields.js';
import { modelNameOf, modelWorkspaceOf } from '../lib/model-resource.js';
import { schemaValue } from '../lib/schema-value.js';
import { modelsStore } from '../models-store.js';
import { useModelSchemas } from './useModelSchemas.js';

type ModelFields = { rows: FieldRow[]; readable: boolean; toggle: (id: string) => void };

/**
 * The fields of the model of a resource, read from what is typed in it, with the ones it calls
 * read from their models. Which are open is remembered with the tab.
 */
export function useModelFields(resource: string): ModelFields {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const typed = useStore(modelsStore, (state) => state.texts[resource]?.schema);
    const schemas = useModelSchemas(workspaceId ?? modelWorkspaceOf(resource));
    const [opened, setOpened] = useRemembered<readonly string[]>('model-fields', []);
    const name = modelNameOf(resource);
    const text = typed ?? schemas.get(name) ?? '';

    const read = useMemo(() => {
        const root = schemaValue(text);
        const named = (model: string) => schemaValue(schemas.get(model) ?? '')?.value;

        if (root === null) {
            return { rows: [], readable: false };
        }

        const book = { root: root.value, named };

        return { rows: modelFields(name, book, new Set(opened)), readable: true };
    }, [text, schemas, name, opened]);

    return {
        ...read,
        toggle: (id) => {
            const open = opened.includes(id);

            setOpened(open ? opened.filter((each) => each !== id) : [...opened, id]);
        },
    };
}
