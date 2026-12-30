import {
    effectiveEnvironment,
    markedSecretNames,
    parseEnvironment,
    parseGlobals,
    parseWorkspace,
    type Environment,
    type FolderChainLevel,
    type Variable,
    type Workspace,
} from '@mandor/schema';
import {
    environmentFile,
    FileReadError,
    globalsFile,
    listEnvironments,
    readFolderChain,
    readKept,
    readTextOrNull,
    workspaceFile,
} from '@mandor/store-fs';
import {
    chainValues,
    composeScope,
    computeDynamicValues,
    globalsSecretKey,
    type VariableScope,
} from '@mandor/vars';

import { broughtBy, declaredNamesOf, namingOf } from './brought-by-call.js';
import { markedSecretValues, rememberSessionSecrets } from '../secret/session-secrets.js';
import type { FileSupply } from '../request/body-file-bytes.js';
import type { ReadSecretValue } from './read-secret-value.js';
import { environmentSecretValues, secretValuesAt } from './environment-secret-values.js';
import type { NamingValues } from './named-destination.js';

/** Where the work lives, which origin it belongs to, and how a kept value is asked for. */
export type EnvironmentPlace = {
    root: string;
    repo: string;
    readSecret: ReadSecretValue;
    /**
     * What the person handed the work from outside its files, as a run's `--var`: above every
     * level on disk, under what scripts set. Under a name marked secret it is a secret, as what
     * a script sets under it.
     */
    handed?: Readonly<Record<string, string>> | undefined;
    /**
     * The values the call itself brought, as an agent's `variables`. One under a name marked
     * secret leaves only for a host the workspace names.
     */
    asked?: Readonly<Record<string, string>> | undefined;
    /**
     * The url is one the call wrote, as a curl an agent hands over: a secret leaves only for a
     * host the workspace names, as with a value of the call that moves the destination.
     */
    urlByCall?: boolean | undefined;
    /** What the caller says of the files the fields of a request send. */
    files?: FileSupply | undefined;
};

/**
 * An environment as a resolution needs it: the file, its plain values and its kept ones; the
 * enabled variables of the workspace, the level below the environment; and the chain of the
 * item, read once, from which the variables of its folders and the auth of the send both come.
 */
export type EnvironmentScope = {
    environment: Environment | null;
    values: Record<string, string>;
    secrets: Record<string, string>;
    /**
     * The names marked secret in any environment of the workspace and in the globals, switched on
     * or not and with a value on this machine or without one: what a script sets or a call brings
     * under one of them is a secret.
     */
    secretNames: readonly string[];
    /** The globals of the origin: plain values from the file, secret ones from this machine. */
    globals: { values: Record<string, string>; secrets: Record<string, string> };
    chain: FolderChainLevel[];
    /**
     * The dynamic values of this send, each made when first read: the URL, the headers, the auth
     * and what scripts are judged against all read the same ones.
     */
    dynamic: Readonly<Record<string, string>>;
    /** What the person handed the work, when they handed anything. */
    handed?: Readonly<Record<string, string>>;
    /** Set when the call brought a secret or wrote the url: what may name where it goes. */
    naming?: NamingValues;
    /** The values the call brought and whether it wrote the url, to say why a secret stayed. */
    asked?: Readonly<Record<string, string>>;
    urlByCall?: boolean;
    /** The names the environment and the globals declare, switched on: what may be handed. */
    declaredNames?: readonly string[];
};

/**
 * Reads an environment and everything a template may need from it. Every border that resolves
 * —opening a socket, sending a frame, sending a request— goes through here, so the values of an environment are
 * gathered in one place and the two never drift into resolving against different things.
 */
export async function environmentScope(
    place: EnvironmentPlace,
    workspaceId: string,
    environmentId: string | null,
    /** The folder the item hangs from; null when what resolves lives in no folder. */
    parentPath: string | null,
): Promise<EnvironmentScope> {
    const effective = await rulingEnvironmentId(place.root, workspaceId, environmentId);
    const environment = await environmentOf(place.root, workspaceId, effective);
    const secrets = await secretsOf(place, workspaceId, effective, environment);
    const declared = await globalVariables(place.root);
    const globals = await globalsOf(place, declared);
    const { environments } = await listEnvironments(place.root, workspaceId);
    const secretNames = markedSecretNames([
        ...environments.flatMap((each) => each.variables),
        ...declared,
    ]);

    // As soon as the values are known, before anything can refuse and write down why: an
    // error message about this resolution is already a border out of the process.
    rememberSessionSecrets([...Object.values(secrets), ...Object.values(globals.secrets)]);

    return {
        environment,
        values: valuesOf(environment),
        secrets,
        secretNames,
        globals,
        chain: await readFolderChain(place.root, workspaceId, parentPath),
        dynamic: computeDynamicValues(),
        ...(place.handed === undefined ? {} : { handed: place.handed }),
        ...broughtBy(place),
        declaredNames: declaredNamesOf(environment, declared),
        ...namingOf(place, secretNames, [...environments.map(valuesOf), globals.values]),
    };
}

/**
 * The levels a template resolves against: what the person handed, the folders of the item, the
 * environment with the values this machine keeps for it, the collection, the globals of the origin
 * and the dynamic values, in the order `composeScope` alone knows. The kept names are marked secret, so what a
 * template builds from them — through a folder's value too — is hidden wherever it is shown.
 * What scripts set goes on top of everything, when the caller has it. Under a name marked secret,
 * what they set and what the person handed are secrets the session has to know before anything of
 * this resolution leaves the process.
 */
export function variableScopeOf(
    scope: EnvironmentScope,
    script?: Readonly<Record<string, string>>,
): VariableScope {
    rememberSessionSecrets([
        ...markedSecretValues(scope.secretNames, scope.handed ?? {}),
        ...markedSecretValues(scope.secretNames, script ?? {}),
    ]);

    return composeScope({
        markedSecret: scope.secretNames,
        ...(script === undefined ? {} : { script }),
        ...(scope.handed === undefined ? {} : { handed: scope.handed }),
        chain: chainValues(scope.chain),
        dynamic: scope.dynamic,
        environment: { ...scope.values, ...scope.secrets },
        secret: Object.keys(scope.secrets),
        globals: { ...scope.globals.values, ...scope.globals.secrets },
        globalsSecret: Object.keys(scope.globals.secrets),
    });
}

/**
 * The environment that rules a resolution: the one chosen and, with none, the default of the
 * workspace, as the window picks it too. One whose file does not exist was deleted, here or on
 * another machine, and counts as not chosen; one that exists and cannot be read refuses later.
 */
export async function rulingEnvironmentId(
    root: string,
    workspaceId: string,
    chosen: string | null,
): Promise<string | null> {
    if (chosen !== null && (await hasEnvironment(root, workspaceId, chosen))) {
        return chosen;
    }

    const preset = effectiveEnvironment(null, await workspaceOf(root, workspaceId));

    if (preset !== null && (await hasEnvironment(root, workspaceId, preset))) {
        return preset;
    }

    return null;
}

async function hasEnvironment(
    root: string,
    workspaceId: string,
    environmentId: string,
): Promise<boolean> {
    return (await readTextOrNull(environmentFile(root, workspaceId, environmentId))) !== null;
}

async function environmentOf(
    root: string,
    workspaceId: string,
    environmentId: string | null,
): Promise<Environment | null> {
    if (environmentId === null) {
        return null;
    }

    const read = await readKept(
        environmentFile(root, workspaceId, environmentId),
        parseEnvironment,
    );

    if (!read.ok) {
        throw new FileReadError(read.warning);
    }

    return read.value;
}

async function secretsOf(
    place: EnvironmentPlace,
    workspaceId: string,
    environmentId: string | null,
    environment: Environment | null,
): Promise<Record<string, string>> {
    if (environment === null || environmentId === null) {
        return {};
    }

    return environmentSecretValues(
        place.readSecret,
        { repo: place.repo, workspaceId, environmentId },
        environment,
    );
}

/**
 * The values the file of the environment carries, which are never the secret ones: what the
 * file holds for a name declared secret is an empty string, and an empty string sent as a
 * credential is a broken request nobody was warned about. A secret this machine keeps no value
 * for stays undefined, so its placeholder survives and the resolution reports it missing.
 */
function valuesOf(environment: Environment | null): Record<string, string> {
    if (environment === null) {
        return {};
    }

    return Object.fromEntries(
        environment.variables
            .filter((variable) => variable.enabled && !variable.secret)
            .map((variable) => [variable.name, variable.value]),
    );
}

/** The workspace file, or nothing when it does not load: it resolves as one that says nothing. */
async function workspaceOf(root: string, workspaceId: string): Promise<Workspace | null> {
    const read = await readKept(workspaceFile(root, workspaceId), parseWorkspace);

    return read.ok ? read.value : null;
}

/** The globals the origin declares; a file that does not load declares none. */
export async function globalVariables(root: string): Promise<readonly Variable[]> {
    const read = await readKept(globalsFile(root), parseGlobals);

    return read.ok ? read.value.variables : [];
}

/** The globals as a resolution reads them: plain values from the file, kept ones from here. */
async function globalsOf(
    place: EnvironmentPlace,
    declared: readonly Variable[],
): Promise<EnvironmentScope['globals']> {
    const values = Object.fromEntries(
        declared
            .filter((variable) => variable.enabled && !variable.secret)
            .map((variable) => [variable.name, variable.value]),
    );
    const secrets = await secretValuesAt(
        place.readSecret,
        (name) => globalsSecretKey(place.repo, name),
        declared,
    );

    return { values, secrets };
}
