import { z } from 'zod';

import type { ItemOrigin } from '../collection/item-origin.js';
import { itemOriginSchema } from '../collection/item-origin-schema.js';
import { entityNameSchema } from '../fields/entity-name-schema.js';
import { slugSchema } from '../fields/slug-schema.js';

/**
 * One `.proto` of a definition: its text, and the path its imports name it by. The path is
 * relative to the definition, never a place on anybody's disk.
 */
export type GrpcProtoFile = { path: string; text: string };

/**
 * The contract a workspace keeps for its gRPC requests: the texts of its `.proto` files, whole,
 * so it reads on any machine.
 */
export type GrpcDefinition = {
    id: string;
    name: string;
    files: GrpcProtoFile[];
    /** Set when an import wrote it; absent means a person did, and an import never overwrites that. */
    origin?: ItemOrigin | undefined;
};

/** What a list of definitions shows: the texts stay on disk until someone opens one. */
export type GrpcDefinitionEntry = Pick<GrpcDefinition, 'id' | 'name'>;

/** A place on a disk starts at a root or a drive, or climbs out with `..`. */
function isRelativePath(path: string): boolean {
    return !/^([a-z]:|\/)/i.test(path) && !path.split('/').includes('..') && !path.includes('\\');
}

const protoFileSchema = z.object({
    path: z
        .string()
        .min(1)
        .refine(isRelativePath, { error: 'Not a path relative to the definition' }),
    text: z.string(),
}) satisfies z.ZodType<GrpcProtoFile>;

/** The file of a definition on disk; the keys this version does not know are kept on write. */
export const grpcDefinitionFileSchema = z.object({
    name: entityNameSchema,
    files: z.array(protoFileSchema).min(1),
    origin: itemOriginSchema.optional(),
});

export type GrpcDefinitionFile = z.infer<typeof grpcDefinitionFileSchema>;

/** A definition as it leaves the workspace, in a bundle or across the bridge. */
export const grpcDefinitionSchema = z.object({
    id: slugSchema,
    name: entityNameSchema,
    files: z.array(protoFileSchema).min(1),
}) satisfies z.ZodType<GrpcDefinition>;

/** One definition of a list. */
export const grpcDefinitionEntrySchema = grpcDefinitionSchema.pick({
    id: true,
    name: true,
}) satisfies z.ZodType<GrpcDefinitionEntry>;
