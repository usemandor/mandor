import { workspaceResource } from '@mandor/shell';

const RESPONSE = workspaceResource('response');

/** Where a shared response lives: its name is the path of the resource. */
export const responseResource = RESPONSE.of;

/** The name back out of the URI. */
export const responseNameOf = RESPONSE.pathOf;

/** The workspace the response belongs to. */
export const responseWorkspaceOf = RESPONSE.workspaceOf;
