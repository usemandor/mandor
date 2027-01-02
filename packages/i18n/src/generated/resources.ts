import type { ErrorCode } from '@mandor/ipc';

import type enAsync from '../lang/en/async.json';
import type enAuth from '../lang/en/auth.json';
import type enChanges from '../lang/en/changes.json';
import type enChoice from '../lang/en/choice.json';
import type enCollections from '../lang/en/collections.json';
import type enCommands from '../lang/en/commands.json';
import type enConflicts from '../lang/en/conflicts.json';
import type enConnections from '../lang/en/connections.json';
import type enCookies from '../lang/en/cookies.json';
import type enDocs from '../lang/en/docs.json';
import type enEditor from '../lang/en/editor.json';
import type enEnvironment from '../lang/en/environment.json';
import type enErrors from '../lang/en/errors.json';
import type enExport from '../lang/en/export.json';
import type enFaults from '../lang/en/faults.json';
import type enGraphql from '../lang/en/graphql.json';
import type enGrpc from '../lang/en/grpc.json';
import type enHistory from '../lang/en/history.json';
import type enImport from '../lang/en/import.json';
import type enMenu from '../lang/en/menu.json';
import type enMessages from '../lang/en/messages.json';
import type enModels from '../lang/en/models.json';
import type enNotices from '../lang/en/notices.json';
import type enOrigins from '../lang/en/origins.json';
import type enPreferences from '../lang/en/preferences.json';
import type enRequests from '../lang/en/requests.json';
import type enSchema from '../lang/en/schema.json';
import type enScripts from '../lang/en/scripts.json';
import type enSheet from '../lang/en/sheet.json';
import type enShell from '../lang/en/shell.json';
import type enSync from '../lang/en/sync.json';
import type enUpdates from '../lang/en/updates.json';
import type enWorkspace from '../lang/en/workspace.json';

/** Every error code main sends has its message. */
type Said<Messages extends Record<ErrorCode, string>> = Messages;

/** What English says: the keys a call site names are typed by it. */
export type EnResource = {
    async: typeof enAsync;
    auth: typeof enAuth;
    changes: typeof enChanges;
    choice: typeof enChoice;
    collections: typeof enCollections;
    commands: typeof enCommands;
    conflicts: typeof enConflicts;
    connections: typeof enConnections;
    cookies: typeof enCookies;
    docs: typeof enDocs;
    editor: typeof enEditor;
    environment: typeof enEnvironment;
    errors: Said<typeof enErrors>;
    export: typeof enExport;
    faults: typeof enFaults;
    graphql: typeof enGraphql;
    grpc: typeof enGrpc;
    history: typeof enHistory;
    import: typeof enImport;
    menu: typeof enMenu;
    messages: typeof enMessages;
    models: typeof enModels;
    notices: typeof enNotices;
    origins: typeof enOrigins;
    preferences: typeof enPreferences;
    requests: typeof enRequests;
    schema: typeof enSchema;
    scripts: typeof enScripts;
    sheet: typeof enSheet;
    shell: typeof enShell;
    sync: typeof enSync;
    updates: typeof enUpdates;
    workspace: typeof enWorkspace;
};

export const DEFAULT_LANGUAGE = 'en';
export const DEFAULT_NAMESPACE = 'shell';
export const LANGUAGE_CODES = ['de', 'en', 'es', 'fr', 'hi', 'ja', 'ko', 'pt', 'ru', 'zh'] as const;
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
    'grpc',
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

export type Language = (typeof LANGUAGE_CODES)[number];
export type MessageNamespace = (typeof NAMESPACES)[number];

/** The chunk of each language: nothing of it is in memory until it is asked for. */
export const LOCALE_LOADERS: Record<Language, () => Promise<{ readMessages: () => object }>> = {
    de: () => import('./locales/de.js'),
    en: () => import('./locales/en.js'),
    es: () => import('./locales/es.js'),
    fr: () => import('./locales/fr.js'),
    hi: () => import('./locales/hi.js'),
    ja: () => import('./locales/ja.js'),
    ko: () => import('./locales/ko.js'),
    pt: () => import('./locales/pt.js'),
    ru: () => import('./locales/ru.js'),
    zh: () => import('./locales/zh.js'),
};
