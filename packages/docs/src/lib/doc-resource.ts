import { workspaceResource } from '@mandor/shell';

const DOC = workspaceResource('doc');

/** Where a doc lives: its file name is the path of the resource. */
export const docResource = DOC.of;

/** The file name back out of the URI. A resource of any other shape names no doc. */
export const docNameOf = DOC.pathOf;

/** The workspace the doc belongs to, which is the workspace main is asked to read it from. */
export const docWorkspaceOf = DOC.workspaceOf;
