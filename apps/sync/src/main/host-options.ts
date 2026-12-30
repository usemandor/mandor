import { join } from 'node:path';

import type { StartHostConfig } from '@mandor/host';
import words from '@mandor/i18n/sync-words';
import menu from '@mandor/i18n/menu-words';
import { forgetWorkspaceHistory } from '@mandor/runner';
import { SYNC_FORMATS, SYNC_KEEPS } from './formats.js';
import { SYNC_HANDLERS } from './sync-handlers.js';

// ESM in the main process: the directory comes from the module, not from a bundler shim.
const mainDir = import.meta.dirname;

/** What Mandor Request decides for itself, and nothing more: its formats, its handlers and its logo. */
export const SYNC_HOST_OPTIONS = {
    appId: 'com.mandor.sync',
    formats: SYNC_FORMATS,
    // The history of a workspace and its bodies live outside its folder, and go with it.
    forgetWorkspace: forgetWorkspaceHistory,
    handlers: SYNC_HANDLERS,
    ...SYNC_KEEPS,
    homepage: 'https://usemandor.com/#request',
    icon: join(mainDir, '../../resources/icon.png'),
    kind: 'sync',
    mainDir,
    // The names of the product read the same in every language: English says them.
    productName: menu.appSync,
    // The folder a person finds on disk carries the name of the app, not the one of the code.
    repoFolder: 'request',
    title: words.windowTitle,
} satisfies StartHostConfig;
