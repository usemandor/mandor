import type * as Shell from '@mandor/shell';
import type * as Ui from '@mandor/ui';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spies = vi.hoisted(() => ({
    loadFirstMessages: vi.fn(() => Promise.resolve()),
    markPointing: vi.fn(() => vi.fn()),
    registerComposerDrafts: vi.fn(() => vi.fn()),
    registerShellCommands: vi.fn(() => vi.fn()),
    saveOnClose: vi.fn(() => vi.fn()),
    signCreatedStyles: vi.fn(),
    warmEditorWhenIdle: vi.fn(),
}));

// The window boots from this file and it is what this file is about: everything it wires is
// tested where it lives, so each piece is doubled and what is asserted is the wiring.
vi.mock('@mandor/ui', async () => {
    const ui = await vi.importActual<typeof Ui>('@mandor/ui');

    return {
        ...ui,
        markPointing: spies.markPointing,
        signCreatedStyles: spies.signCreatedStyles,
        warmEditorWhenIdle: spies.warmEditorWhenIdle,
    };
});
vi.mock('@mandor/shell', async () => {
    const shell = await vi.importActual<typeof Shell>('@mandor/shell');

    return {
        ...shell,
        registerShellCommands: spies.registerShellCommands,
        saveOnClose: spies.saveOnClose,
    };
});
vi.mock('@mandor/prefs', () => ({
    loadFirstMessages: spies.loadFirstMessages,
    PreferencesApplication: ({ children }: { children: unknown }) => children,
    PreferencesProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock('../../../src/renderer/app/AsyncApp.js', () => ({ AsyncApp: () => <p>Async vivo</p> }));
vi.mock('../../../src/renderer/events/composer-drafts.js', () => ({
    registerComposerDrafts: spies.registerComposerDrafts,
}));

beforeEach(() => {
    vi.resetModules();
    document.body.innerHTML = '';
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('mount-async', () => {
    it('registers what the window is made of, draws the app and warms the editor', async () => {
        document.body.innerHTML = '<div id="root"></div>';

        // The module draws the window as it loads; the first frame lands inside act.
        await act(async () => {
            await import('../../../src/renderer/app/mount-async.js');
        });

        expect(await screen.findByText('Async vivo')).toBeTruthy();
        expect(spies.signCreatedStyles).toHaveBeenCalledOnce();
        expect(spies.loadFirstMessages).toHaveBeenCalledOnce();
        expect(spies.markPointing).toHaveBeenCalledOnce();
        expect(spies.registerComposerDrafts).toHaveBeenCalledOnce();
        expect(spies.registerShellCommands).toHaveBeenCalledOnce();
        expect(spies.saveOnClose).toHaveBeenCalledOnce();
        expect(spies.warmEditorWhenIdle).toHaveBeenCalledOnce();
    });

    it('refuses to start in a page without its root', async () => {
        await expect(import('../../../src/renderer/app/mount-async.js')).rejects.toThrow(
            'renderer root is missing',
        );
    });
});
