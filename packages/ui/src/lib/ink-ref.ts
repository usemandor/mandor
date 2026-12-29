/**
 * Hands an element a colour known only while the app runs, as `--ink`, for the sheet to paint it
 * with: the policy of the window refuses a style written in the markup, not one set on the node.
 */
export function inkRef(color: string): (element: HTMLElement | null) => void {
    return (element) => {
        element?.style.setProperty('--ink', color);
    };
}
