import type { ModelNode } from '@mandor/schema';
import { initialFiledSlice, type FiledSlice, type TreeChange } from '@mandor/shell';

import type { ResponseAnswer } from './lib/response-answer.js';

/** One change of the tree of models, on its way to the disk. */
export type ModelChange = TreeChange<ModelNode>;

/** What a person writes of a model. */
export type ModelText = { description: string; schema: string };

export type ModelsSlice = FiledSlice<ModelNode> & {
    /** The text of each open model, by resource: two tabs on one file share one entry. */
    texts: Record<string, ModelText>;
    /** What each open shared response answers, by resource. */
    answers: Record<string, ResponseAnswer>;
    /** Resources whose text was asked for and has not arrived. */
    reading: string[];
    /** The schema of every model of `schemasOf`, by name; `null` until something needs them. */
    schemas: Readonly<Record<string, string>> | null;
    /** The workspace whose schemas were asked for. */
    schemasOf: string | null;
    /** The read of the schemas failed: the models are there and none can be judged by. */
    schemasFailed: boolean;
    /** A renamed model that scripts still call by its old name, until the window says so. */
    stale: StaleScripts | null;
    /** What became of a shared response a request wrote on, until the window says so. */
    notice: SharedNotice | null;
};

/** What a change made from a request did with a shared response. */
export type SharedNotice = { kind: 'written' | 'renamed' | 'detached'; name: string };

/** The model, by its new name, and how many scripts still write the old one. */
export type StaleScripts = { workspaceId: string; name: string; count: number };

export function initialModelsSlice(): ModelsSlice {
    return {
        ...initialFiledSlice<ModelNode>(),
        texts: {},
        answers: {},
        reading: [],
        schemas: null,
        schemasOf: null,
        schemasFailed: false,
        stale: null,
        notice: null,
    };
}
