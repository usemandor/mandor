import { type ModelContent, modelFileName, parseModelFile } from '@mandor/schema';
import type { Document } from 'yaml';

import { fileExists } from '../disk/file-exists.js';
import { FileReadError } from '../disk/file-read-error.js';
import { readDocument } from '../disk/read-document.js';
import { treeFile } from '../tree/tree-path.js';
import { ModelMissingError } from './model-missing-error.js';
import { modelsSpace } from './models-space.js';

type ModelDocument = { file: string; document: Document; value: ModelContent };

/** The file of a model found by its name. One that is missing or unreadable is refused. */
export async function readModelDocument(
    root: string,
    workspaceId: string,
    name: string,
): Promise<ModelDocument> {
    const file = treeFile(modelsSpace(root, workspaceId), modelFileName(name));
    const read = await readDocument(file, parseModelFile);

    if (!read.ok) {
        const there = await fileExists(file);

        throw there ? new FileReadError(read.warning) : new ModelMissingError(file, name);
    }

    return { file, document: read.document, value: read.value };
}
