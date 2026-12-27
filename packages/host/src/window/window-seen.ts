/** The slice of a `BrowserWindow` that says whether anyone can be looking at it. */
export type SeenWindow = {
    isDestroyed(): boolean;
    isMinimized(): boolean;
    isVisible(): boolean;
};

/** Whether the window is on a screen: minimized or hidden it is not, without the focus it is. */
export function windowSeen(window: SeenWindow): boolean {
    return !window.isDestroyed() && window.isVisible() && !window.isMinimized();
}
