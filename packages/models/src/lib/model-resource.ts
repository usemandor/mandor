import { workspaceResource } from '@mandor/shell';

const MODEL = workspaceResource('model');

/** Where a model lives: its name is the path of the resource. */
export const modelResource = MODEL.of;

/** The name back out of the URI. A resource of any other shape names no model. */
export const modelNameOf = MODEL.pathOf;

/** The workspace the model belongs to, which is the workspace main is asked to read it from. */
export const modelWorkspaceOf = MODEL.workspaceOf;
