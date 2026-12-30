import { type Environment, environmentSchema, newId, parseEnvironment } from '@mandor/schema';
import {
    deleteEnvironment,
    environmentFile,
    listEnvironments,
    readHashed,
    repoRelative,
    unchangedText,
    updateEnvironment,
    writeEnvironment,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { asRead } from './as-read.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { idsCalled, sameNameAs } from './same-name.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { validated } from './validated.js';
import { assertNoTypedSecret, changedVariables, VARIABLE_SENT } from './variable-change.js';
import { writtenInRepo } from './written-in-repo.js';

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const TARGET = {
    workspace: WORKSPACE,
    environment: z.string().describe('The environment, by its name or its id.'),
    expectedHash: z.string().describe('The hash list_environments or the last write answered.'),
};

const CREATE_INPUT = toolArguments({
    workspace: WORKSPACE,
    name: z.string(),
    variables: z.array(VARIABLE_SENT).optional(),
});

const UPDATE_INPUT = toolArguments({
    ...TARGET,
    name: z.string().optional(),
    set: z
        .array(VARIABLE_SENT)
        .optional()
        .describe('Variables to add or change, by name; the others stay.'),
    remove: z.array(z.string()).optional().describe('Names of variables to take away.'),
});

const DELETE_INPUT = toolArguments(TARGET);

/** The environment a name or an id names; a name two share asks for the id. */
export async function namedEnvironment(
    { repo, workspace }: FoundWorkspace,
    written: string,
): Promise<Environment> {
    const { environments } = await listEnvironments(repo.root, workspace.id);
    const named = environments.filter(({ id, name }) => id === written || name === written);
    const [only] = named;

    if (only === undefined || named.length > 1) {
        const said = only === undefined ? 'has no environment' : 'has several environments named';

        throw new Error(
            `"${workspace.name}" ${said} "${written}". list_environments gives their names and ids.`,
        );
    }

    return only;
}

/** Where an environment is written, and the path git knows its file by. */
function placeOf({ repo, workspace }: FoundWorkspace, id: string) {
    const file = environmentFile(repo.root, workspace.id, id);

    return { file, paths: [repoRelative(repo.root, file)] };
}

async function answer(file: string, id: string, name: string) {
    const { hash } = await readHashed(file, parseEnvironment);

    return { id, hash, name };
}

async function created(
    context: McpContext,
    { workspace: written, name, variables = [] }: z.infer<typeof CREATE_INPUT>,
): Promise<object> {
    const found = await findWorkspace(context, written);
    const environment = validated(
        environmentSchema,
        { id: newId(), name, variables: changedVariables([], variables) },
        'environment',
    );
    const { file, paths } = placeOf(found, environment.id);

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths,
        change: () => ({ kind: 'create-environment', name: environment.name }),
        work: async () => {
            const { root } = found.repo;
            const held = await listEnvironments(root, found.workspace.id);
            const twins = idsCalled(held.environments, environment.name);

            await writeEnvironment(root, found.workspace.id, environment);

            return {
                ...(await answer(file, environment.id, environment.name)),
                ...sameNameAs(twins),
            };
        },
    });
}

async function updated(context: McpContext, input: z.infer<typeof UPDATE_INPUT>): Promise<object> {
    const { expectedHash, name, set = [], remove = [] } = input;
    const found = await findWorkspace(context, input.workspace);
    const { id } = await namedEnvironment(found, input.environment);
    const { root } = found.repo;
    const { file, paths } = placeOf(found, id);

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths,
        change: (result: { name: string }) => ({ kind: 'update-environment', name: result.name }),
        work: async () => {
            await asRead(input.environment, () => unchangedText(file, expectedHash));

            const before = await namedEnvironment(found, id);

            assertNoTypedSecret(before.variables);

            const next = validated(
                environmentSchema,
                {
                    ...before,
                    name: name ?? before.name,
                    variables: changedVariables(before.variables, set, remove),
                },
                'environment',
            );

            await updateEnvironment({
                root,
                workspaceId: found.workspace.id,
                environmentId: id,
                changes: { name: next.name, variables: next.variables },
            });

            return answer(file, id, next.name);
        },
    });
}

async function deleted(context: McpContext, input: z.infer<typeof DELETE_INPUT>): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { id, name } = await namedEnvironment(found, input.environment);
    const { file, paths } = placeOf(found, id);

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths,
        change: () => ({ kind: 'delete-environment', name }),
        work: async () => {
            await asRead(input.environment, () => unchangedText(file, input.expectedHash));
            // A value typed into the file is nowhere else: taking the file away loses it.
            assertNoTypedSecret((await namedEnvironment(found, id)).variables);
            await deleteEnvironment(found.repo.root, found.workspace.id, id);

            return { deleted: id, name };
        },
    });
}

/** The tools that make, change and take away the environments of a workspace. */
export function registerEnvironmentTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_environment',
        {
            title: 'Create an environment',
            description:
                'A set of variables {{name}} resolves against, such as baseUrl. A key or a password goes as secret: true with no value.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await created(context, input)),
    );
    server.registerTool(
        'update_environment',
        {
            title: 'Update an environment',
            description: 'Changes its name, or some variables by name without sending the rest.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updated(context, input)),
    );
    server.registerTool(
        'delete_environment',
        {
            title: 'Delete an environment',
            description: 'Takes an environment away. The origin keeps it in its history.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deleted(context, input)),
    );
}
