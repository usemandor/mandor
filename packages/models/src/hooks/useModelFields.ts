import { useRemembered } from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { modelFields, type FieldRow } from '../lib/model-fields.js';
import { modelNameOf, modelWorkspaceOf } from '../lib/model-resource.js';
import { modelDocumentOf, schemaReader } from '../lib/schema-reader.js';
import { modelsStore } from '../models-store.js';
import { useModelSchemas } from './useModelSchemas.js';

type ModelFields = { rows: FieldRow[]; readable: boolean; toggle: (id: string) => void };

/**
 * The fields of the model of a resource, read from what is typed in it, with the ones it calls
 * read from their models. Which are open is remembered with the tab.
 */
export function useModelFields(resource: string): ModelFields {
    const workspaceId = modelWorkspaceOf(resource);
    const typed = useStore(modelsStore, (state) => state.texts[resource]?.schema);
    const complete = useStore(
        modelsStore,
        (state) => state.schemasOf === workspaceId && state.schemas !== null,
    );
    const schemas = useModelSchemas(workspaceId);
    const [opened, setOpened] = useRemembered<readonly string[]>('model-fields', []);
    const name = modelNameOf(resource);
    const text = typed ?? schemas.get(name) ?? '';
    const named = useMemo(() => schemaReader(schemas), [schemas]);
    const document = useMemo(() => modelDocumentOf(text), [text]);

    const read = useMemo(() => {
        if (document === null) {
            return { rows: [], readable: false };
        }

        const book = { named, complete };

        return { rows: modelFields(name, document, book, new Set(opened)), readable: true };
    }, [document, named, complete, name, opened]);

    return {
        ...read,
        toggle: (id) => {
            const open = opened.includes(id);

            setOpened(open ? opened.filter((each) => each !== id) : [...opened, id]);
        },
    };
}
