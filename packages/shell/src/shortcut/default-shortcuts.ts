/**
 * Where a shortcut listens. `window` steps aside while something is being typed, which is what
 * most shortcuts want; `editing` keeps working inside a text field, for the ones that belong to
 * the field itself and for those an editor or a browser would answer while writing.
 */
type ShortcutScope = 'editing' | 'window';

/** One line of the table: what to run, which keys ask for it, and where they are heard. */
export type Shortcut = {
    combination: string;
    command: string;
    scope: ShortcutScope;
    /**
     * It acts on the tabs: the field it is pressed in is left first, so it hands over what it
     * holds as it would for a click on a tab, and a dialog in front of them keeps it.
     */
    onTabs?: true;
};

/**
 * The shortcuts the window is born with.
 *
 * They live together as data instead of spread through the code that runs them, so the whole
 * keyboard can be read at once and, later, handed to whoever wants to change it.
 *
 * `$mod` is `Ctrl` on Windows and Linux and `Cmd` on macOS, and the key is named by its code so
 * a keyboard layout cannot move it somewhere else.
 */
export const DEFAULT_SHORTCUTS: readonly Shortcut[] = [
    // The one shortcut that has to work from inside a text field: it is the way out of not
    // knowing the rest of them.
    { combination: '$mod+Shift+KeyP', command: 'shell.commandPalette', scope: 'editing' },
    { combination: '$mod+Shift+KeyF', command: 'workspace.search', scope: 'editing' },
    // The settings are where the editor's own options live, so they open from inside one too.
    { combination: '$mod+Comma', command: 'shell.openSettings', scope: 'editing' },
    // The zoom of the whole window. Main hears these before the page does, whatever character the
    // layout types with them, so here they are said for the list of shortcuts and the palette.
    { combination: '$mod+Equal', command: 'window.zoomIn', scope: 'editing' },
    { combination: '$mod+Minus', command: 'window.zoomOut', scope: 'editing' },
    { combination: '$mod+Digit0', command: 'window.zoomReset', scope: 'editing' },
    { combination: '$mod+Backslash', command: 'group.splitRight', scope: 'window' },
    { combination: '$mod+Shift+Backslash', command: 'group.splitDown', scope: 'window' },
    { combination: '$mod+Shift+KeyW', command: 'group.close', scope: 'editing', onTabs: true },
    { combination: '$mod+KeyM', command: 'group.toggleMaximized', scope: 'window' },
    // The console comes out from inside a field too: it is where a send or a script just wrote.
    // Postman's own key, so the hand that knows it finds it here.
    { combination: '$mod+Alt+KeyC', command: 'shell.toggleConsole', scope: 'editing' },
    // Postman's key for its two-pane view, so the hand that knows it finds it here.
    { combination: '$mod+Alt+KeyV', command: 'shell.togglePaneLayout', scope: 'window' },
    { combination: '$mod+Digit1', command: 'group.focus.1', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit2', command: 'group.focus.2', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit3', command: 'group.focus.3', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit4', command: 'group.focus.4', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit5', command: 'group.focus.5', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit6', command: 'group.focus.6', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit7', command: 'group.focus.7', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit8', command: 'group.focus.8', scope: 'editing', onTabs: true },
    { combination: '$mod+Digit9', command: 'group.focus.9', scope: 'editing', onTabs: true },
    { combination: '$mod+KeyW', command: 'tab.close', scope: 'editing', onTabs: true },
    { combination: '$mod+Alt+KeyW', command: 'tab.closeOthers', scope: 'window' },
    { combination: '$mod+KeyK KeyU', command: 'tab.closeSaved', scope: 'window' },
    { combination: '$mod+KeyK $mod+KeyW', command: 'tab.closeAll', scope: 'window' },
    { combination: '$mod+KeyK Enter', command: 'tab.keepOpen', scope: 'window' },
    // One key per command: letting go of a pin is in the menu, the palette and the pin itself.
    { combination: '$mod+KeyK Shift+Enter', command: 'tab.pin', scope: 'window' },
    { combination: '$mod+Alt+ArrowRight', command: 'tab.moveAside', scope: 'window' },
    { combination: '$mod+Alt+Backslash', command: 'tab.openAside', scope: 'window' },
    { combination: '$mod+Shift+KeyT', command: 'tab.reopen', scope: 'editing', onTabs: true },
    { combination: '$mod+Shift+KeyA', command: 'tab.search', scope: 'editing', onTabs: true },
    // Going from tab to tab is not editing the field the focus is in, so it works from inside one.
    { combination: '$mod+PageDown', command: 'tab.next', scope: 'editing' },
    { combination: '$mod+PageUp', command: 'tab.previous', scope: 'editing' },
    // Control on every platform: Cmd+Tab belongs to macOS, which switches apps with it.
    { combination: 'Control+Tab', command: 'tab.recent', scope: 'editing' },
    { combination: 'Control+Shift+Tab', command: 'tab.recentBack', scope: 'editing' },
    { combination: '$mod+Shift+PageDown', command: 'tab.moveRight', scope: 'window' },
    { combination: '$mod+Shift+PageUp', command: 'tab.moveLeft', scope: 'window' },
];
