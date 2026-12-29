import { useLayoutEffect } from 'react';

/**
 * A choice named on the root of the document, for the stylesheets to read, and taken away with
 * the window. A layout effect: named before the first paint, so nothing is drawn one way and
 * then moved. The `unnamed` value names nothing: the stylesheets then follow what the system
 * asks for.
 */
export function useRootData(name: string, value: string, unnamed?: string): void {
    useLayoutEffect(() => {
        const root = document.documentElement;

        if (value === unnamed) {
            root.removeAttribute(`data-${name}`);
        } else {
            root.dataset[name] = value;
        }

        return () => {
            root.removeAttribute(`data-${name}`);
        };
    }, [name, value, unnamed]);
}
