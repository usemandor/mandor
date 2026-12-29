import { quotedFamily } from './font-family.js';

/**
 * Hands an element a font known only while the app runs, as `--face`, for the sheet to write it
 * in: the policy of the window refuses a style written in the markup, not one set on the node.
 */
export function faceRef(family: string): (element: HTMLElement | null) => void {
    return (element) => {
        element?.style.setProperty('--face', quotedFamily(family));
    };
}
