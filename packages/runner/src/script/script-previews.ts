import { SCRIPT_PREVIEW_CHARS, type ScriptVariablePreview } from '@mandor/ipc';
import { markedSecretNames } from '@mandor/schema';
import { listEnvironments } from '@mandor/store-fs';

import { type EnvironmentPlace, globalVariables } from '../environment/environment-scope.js';
import { answerRedactor } from '../secret/redact-message.js';
import { markedSecretValues, rememberSessionSecrets } from '../secret/session-secrets.js';
import type { ScriptVariables } from './script-variables.js';

/** Hidden before it is cut: a secret cut in half would no longer be known as one. */
export function previewsOf(
    values: Readonly<Record<string, string>>,
    hide: (text: string) => string,
): ScriptVariablePreview[] {
    return Object.entries(values).map(([name, value]) => ({
        name,
        preview: hide(value).slice(0, SCRIPT_PREVIEW_CHARS),
    }));
}

/**
 * What scripts set in a workspace, by environment (`''` for none), for a window that opens after
 * they did: no send has resolved yet, so what is marked secret is learned here first.
 */
export async function workspaceScriptPreviews(
    { root, repo }: Pick<EnvironmentPlace, 'root' | 'repo'>,
    workspaceId: string,
    set: Pick<ScriptVariables, 'values'>,
): Promise<Record<string, ScriptVariablePreview[]>> {
    const [globals, { environments }] = await Promise.all([
        globalVariables(root),
        listEnvironments(root, workspaceId),
    ]);
    const places = [null, ...environments].map((environment) => ({
        environmentId: environment?.id ?? null,
        marked: markedSecretNames([...(environment?.variables ?? []), ...globals]),
    }));
    const found = places.map(({ environmentId, marked }) => {
        const values = set.values({ origin: repo, workspaceId, environmentId });

        rememberSessionSecrets(markedSecretValues(marked, values));

        return [environmentId ?? '', values] as const;
    });
    // One redactor for all, made once every value marked secret is known.
    const hide = answerRedactor();

    return Object.fromEntries(
        found
            .filter(([, values]) => Object.keys(values).length > 0)
            .map(([environmentId, values]) => [environmentId, previewsOf(values, hide)]),
    );
}
