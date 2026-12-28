import { z } from 'zod';

import { modelNameSchema } from './model-name-schema.js';

/**
 * One line of the tree of the models of a workspace. A folder is named by the person and filed
 * under an id; a model is filed under its name, which is its identity wherever it sits. `path`
 * says where it sits: folder ids, and the file name of a model. Two folders can hold one name
 * after a hand edit or a merge: the model is one of the two files, the other is `duplicate`.
 */
export type ModelNode =
    | { kind: 'folder'; path: string; title: string; children: ModelNode[] }
    | {
          kind: 'model';
          path: string;
          name: string;
          title: string;
          description?: string | undefined;
          duplicate?: true | undefined;
      };

export const modelNodeSchema: z.ZodType<ModelNode> = z.lazy(() =>
    z.discriminatedUnion('kind', [
        z.object({
            kind: z.literal('folder'),
            path: z.string(),
            title: z.string(),
            children: z.array(modelNodeSchema),
        }),
        z.object({
            kind: z.literal('model'),
            path: z.string(),
            name: modelNameSchema,
            title: z.string(),
            description: z.string().optional(),
            duplicate: z.literal(true).optional(),
        }),
    ]),
);
