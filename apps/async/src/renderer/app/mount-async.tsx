import '@mandor/ui/styles.css';
import '@mandor/docs/prose.css';
import '@mandor/shell/grid.css';
import '@mandor/env/styles/key-value.css';

import { loadFirstMessages, PreferencesApplication, PreferencesProvider } from '@mandor/prefs';
import {
    FaultBoundary,
    registerShellCommands,
    rootErrorOptions,
    saveOnClose,
    watchRendererFaults,
} from '@mandor/shell';
import { markPointing, signCreatedStyles, warmEditorWhenIdle } from '@mandor/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { AsyncApp } from './AsyncApp.js';
import { registerComposerDrafts } from '../events/composer-drafts.js';

const rootElement = document.getElementById('root');

if (rootElement === null) {
    throw new Error('renderer root is missing');
}

// Before anything draws: the first sheet written at runtime can be the scroll lock of a menu.
signCreatedStyles();

// Before anything can fail: what React and the window leave uncaught ends in the log.
const stopFaults = watchRendererFaults(window);

const stopPointing = markPointing();

const stopDrafts = registerComposerDrafts();
const stopCommands = registerShellCommands();
const stopSaving = saveOnClose();
const root = createRoot(rootElement, rootErrorOptions());

// The first frame is already in the language of the person.
await loadFirstMessages();

root.render(
    <StrictMode>
        <PreferencesProvider>
            <PreferencesApplication>
                <FaultBoundary scope="window">
                    <AsyncApp />
                </FaultBoundary>
            </PreferencesApplication>
        </PreferencesProvider>
    </StrictMode>,
);

// Every event is written in the editor: the first one opened does not wait for it to load.
warmEditorWhenIdle();

if (import.meta.hot !== undefined) {
    import.meta.hot.dispose(() => {
        stopFaults();
        stopPointing();
        stopSaving();
        stopCommands();
        stopDrafts();
        root.unmount();
    });
}
