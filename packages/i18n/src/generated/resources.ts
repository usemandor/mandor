import type { ErrorCode } from '@mandor/ipc';

import enAsync from '../lang/en/async.json';
import enAuth from '../lang/en/auth.json';
import enChanges from '../lang/en/changes.json';
import enChoice from '../lang/en/choice.json';
import enCollections from '../lang/en/collections.json';
import enCommands from '../lang/en/commands.json';
import enConflicts from '../lang/en/conflicts.json';
import enConnections from '../lang/en/connections.json';
import enCookies from '../lang/en/cookies.json';
import enDocs from '../lang/en/docs.json';
import enEditor from '../lang/en/editor.json';
import enEnvironment from '../lang/en/environment.json';
import enErrors from '../lang/en/errors.json';
import enExport from '../lang/en/export.json';
import enFaults from '../lang/en/faults.json';
import enGraphql from '../lang/en/graphql.json';
import enHistory from '../lang/en/history.json';
import enImport from '../lang/en/import.json';
import enMenu from '../lang/en/menu.json';
import enMessages from '../lang/en/messages.json';
import enModels from '../lang/en/models.json';
import enNotices from '../lang/en/notices.json';
import enOrigins from '../lang/en/origins.json';
import enPreferences from '../lang/en/preferences.json';
import enRequests from '../lang/en/requests.json';
import enSchema from '../lang/en/schema.json';
import enScripts from '../lang/en/scripts.json';
import enSheet from '../lang/en/sheet.json';
import enShell from '../lang/en/shell.json';
import enSync from '../lang/en/sync.json';
import enUpdates from '../lang/en/updates.json';
import enWorkspace from '../lang/en/workspace.json';
import esAsync from '../lang/es/async.json';
import esAuth from '../lang/es/auth.json';
import esChanges from '../lang/es/changes.json';
import esChoice from '../lang/es/choice.json';
import esCollections from '../lang/es/collections.json';
import esCommands from '../lang/es/commands.json';
import esConflicts from '../lang/es/conflicts.json';
import esConnections from '../lang/es/connections.json';
import esCookies from '../lang/es/cookies.json';
import esDocs from '../lang/es/docs.json';
import esEditor from '../lang/es/editor.json';
import esEnvironment from '../lang/es/environment.json';
import esErrors from '../lang/es/errors.json';
import esExport from '../lang/es/export.json';
import esFaults from '../lang/es/faults.json';
import esGraphql from '../lang/es/graphql.json';
import esHistory from '../lang/es/history.json';
import esImport from '../lang/es/import.json';
import esMenu from '../lang/es/menu.json';
import esMessages from '../lang/es/messages.json';
import esModels from '../lang/es/models.json';
import esNotices from '../lang/es/notices.json';
import esOrigins from '../lang/es/origins.json';
import esPreferences from '../lang/es/preferences.json';
import esRequests from '../lang/es/requests.json';
import esSchema from '../lang/es/schema.json';
import esScripts from '../lang/es/scripts.json';
import esSheet from '../lang/es/sheet.json';
import esShell from '../lang/es/shell.json';
import esSync from '../lang/es/sync.json';
import esUpdates from '../lang/es/updates.json';
import esWorkspace from '../lang/es/workspace.json';

type PluralCategory = 'few' | 'many' | 'one' | 'other' | 'two' | 'zero';

/** Every English key; the plural forms are each language's own, checked when generating. */
type LocaleMessages<Value> = Value extends string
    ? string
    : {
          [
              Key in keyof Value as Key extends `${string}_${PluralCategory}` ? never : Key
          ]: LocaleMessages<Value[Key]>;
      };

const EN_ERRORS = enErrors satisfies Record<ErrorCode, string>;

export const EN_RESOURCE = {
    async: enAsync,
    auth: enAuth,
    changes: enChanges,
    choice: enChoice,
    collections: enCollections,
    commands: enCommands,
    conflicts: enConflicts,
    connections: enConnections,
    cookies: enCookies,
    docs: enDocs,
    editor: enEditor,
    environment: enEnvironment,
    errors: EN_ERRORS,
    export: enExport,
    faults: enFaults,
    graphql: enGraphql,
    history: enHistory,
    import: enImport,
    menu: enMenu,
    messages: enMessages,
    models: enModels,
    notices: enNotices,
    origins: enOrigins,
    preferences: enPreferences,
    requests: enRequests,
    schema: enSchema,
    scripts: enScripts,
    sheet: enSheet,
    shell: enShell,
    sync: enSync,
    updates: enUpdates,
    workspace: enWorkspace,
};

const ES_RESOURCE = {
    async: esAsync,
    auth: esAuth,
    changes: esChanges,
    choice: esChoice,
    collections: esCollections,
    commands: esCommands,
    conflicts: esConflicts,
    connections: esConnections,
    cookies: esCookies,
    docs: esDocs,
    editor: esEditor,
    environment: esEnvironment,
    errors: esErrors,
    export: esExport,
    faults: esFaults,
    graphql: esGraphql,
    history: esHistory,
    import: esImport,
    menu: esMenu,
    messages: esMessages,
    models: esModels,
    notices: esNotices,
    origins: esOrigins,
    preferences: esPreferences,
    requests: esRequests,
    schema: esSchema,
    scripts: esScripts,
    sheet: esSheet,
    shell: esShell,
    sync: esSync,
    updates: esUpdates,
    workspace: esWorkspace,
} satisfies LocaleMessages<typeof EN_RESOURCE>;

export const DEFAULT_LANGUAGE = 'en';
export const DEFAULT_NAMESPACE = 'shell';
export const LANGUAGE_CODES = ['en', 'es'] as const;
export const NAMESPACES = [
    'async',
    'auth',
    'changes',
    'choice',
    'collections',
    'commands',
    'conflicts',
    'connections',
    'cookies',
    'docs',
    'editor',
    'environment',
    'errors',
    'export',
    'faults',
    'graphql',
    'history',
    'import',
    'menu',
    'messages',
    'models',
    'notices',
    'origins',
    'preferences',
    'requests',
    'schema',
    'scripts',
    'sheet',
    'shell',
    'sync',
    'updates',
    'workspace',
] as const;
export const RESOURCES = {
    en: EN_RESOURCE,
    es: ES_RESOURCE,
};

export type Language = (typeof LANGUAGE_CODES)[number];
export type MessageNamespace = (typeof NAMESPACES)[number];
