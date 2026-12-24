import { vi } from 'vitest';

/**
 * Makes the layers that match fade out as they do in the window: the browser reports the animation
 * the theme gives a closing layer, and the layer stays on screen until it ends. Undone by
 * `vi.restoreAllMocks()`.
 */
export function fadesOut(selector: string): void {
    const computed = window.getComputedStyle.bind(window);

    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = computed(element, pseudo);

        if (!element.matches(selector)) {
            return style;
        }

        return new Proxy(style, {
            get(target, key) {
                if (key === 'animationName') {
                    return element.getAttribute('data-state') === 'closed'
                        ? 'mandor-layer-out'
                        : 'mandor-layer-in';
                }

                const value: unknown = Reflect.get(target, key, target);

                if (typeof value === 'function') {
                    const bound: unknown = value.bind(target);

                    return bound;
                }

                return value;
            },
        });
    });
}
