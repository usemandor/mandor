import {
    type CollectionItem,
    type FolderChainLevel,
    httpSendOf,
    isSentOverHttp,
    parseSendableItem,
    type RequestScripts,
    type Variable,
} from '@mandor/schema';
import { declaredVariablesOf } from '@mandor/script';
import { listEnvironments, readFolderChain } from '@mandor/store-fs';
import {
    chainValues,
    composeScope,
    computeDynamicValues,
    resolveTemplates,
    type VariableScope,
} from '@mandor/vars';

import { globalVariables } from '../environment/environment-scope.js';
import { requestTemplates } from './request-templates.js';
import { toldNames } from './told-names.js';
import { unfilledNamesOf } from './unfilled-names.js';

/** An item just written: its kind, its fields and the folder it hangs from. */
export type WrittenPlace = {
    root: string;
    workspaceId: string;
    parentPath: string | null;
    item: Pick<CollectionItem, 'kind' | 'name' | 'body'>;
};

/**
 * Every name something could fill, each with a stand-in value: which one rules is chosen when the
 * request is sent, so a name one environment defines is defined, secret or not.
 */
function definedScope(
    variables: readonly Variable[],
    chain: readonly FolderChainLevel[],
): VariableScope {
    const enabled = variables.filter((variable) => variable.enabled);

    return composeScope({
        chain: chainValues(chain),
        environment: Object.fromEntries(enabled.map(({ name }) => [name, 'x'])),
        dynamic: computeDynamicValues(),
    });
}

/**
 * The names the scripts that run before the request give a value, written out: those of the
 * request and of its folders.
 */
function scriptedNames(
    own: RequestScripts | undefined,
    chain: readonly FolderChainLevel[],
): Set<string> {
    const levels = [own, ...chain.map((level) => level.settings.scripts)];
    const sources = levels.flatMap((scripts) => {
        const entry = scripts?.onBeforeRequest;

        return entry === undefined || entry.enabled === false ? [] : [entry.source];
    });

    return new Set(declaredVariablesOf(sources));
}

/**
 * What a write says of a request that names what nothing defines: the variables of its url,
 * query, headers and body that no environment, global or folder gives, and the `:name` of its
 * path no row fills, but for those a script gives before the send. Nothing for what is not sent
 * over HTTP. A warning: it is saved as it came.
 */
export async function writtenNames({
    root,
    workspaceId,
    parentPath,
    item,
}: WrittenPlace): Promise<{ undefinedVariables?: string[] }> {
    if (!isSentOverHttp(item.kind)) {
        return {};
    }

    const request = httpSendOf(parseSendableItem({ ...item, tags: [] }));
    const { environments } = await listEnvironments(root, workspaceId);
    const variables = [
        ...environments.flatMap((each) => each.variables),
        ...(await globalVariables(root)),
    ];
    const chain = await readFolderChain(root, workspaceId, parentPath);
    const { values, missing } = resolveTemplates(
        requestTemplates(request),
        definedScope(variables, chain),
    );

    const scripted = scriptedNames(request.scripts, chain);
    const unscripted = missing.filter(({ name }) => !scripted.has(name));
    const unfilled = unfilledNamesOf({ request, values, missing: unscripted, secretNames: [] });

    return toldNames([], unfilled);
}
