import { join } from 'node:path';

import type { StartHostConfig } from '@mandor/host';
import words from '@mandor/i18n/async-words';
import menu from '@mandor/i18n/menu-words';
import { ASYNC_HANDLERS } from './async-handlers.js';
import { ASYNC_FORMATS, ASYNC_KEEPS } from './formats.js';

// ESM in the main process: the directory comes from the module, and the shim the bundler used
// to inject is one graph shape away from vanishing.
const mainDir = import.meta.dirname;

export const ASYNC_HOST_OPTIONS = {
    appId: 'com.mandor.async',
    formats: ASYNC_FORMATS,
    handlers: ASYNC_HANDLERS,
    ...ASYNC_KEEPS,
    homepage: 'https://usemandor.com/#realtime',
    icon: join(mainDir, '../../resources/icon.png'),
    kind: 'async',
    mainDir,
    // The names of the product read the same in every language: English says them.
    productName: menu.appAsync,
    // The folder a person finds on disk carries the name of the app, not the one of the code.
    repoFolder: 'realtime',
    title: words.windowTitle,
} satisfies StartHostConfig;
