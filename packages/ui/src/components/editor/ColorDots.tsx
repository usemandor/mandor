import { inkRef } from '../../lib/ink-ref.js';

type ColorDotsProps = {
    colors: readonly string[];
};

/**
 * A few colours as a row of dots, to tell a theme from another at a glance. Its name says which
 * it is, so the dots are left unread; a faint ring keeps a pale colour on a pale ground.
 */
export function ColorDots({ colors }: ColorDotsProps) {
    return (
        <span
            aria-hidden
            className="flex shrink-0 items-center gap-gap-tight"
            data-part="color-dots"
        >
            {colors.map((color, at) => (
                <span
                    className="size-2 rounded-full ring-1 ring-border-subtle ring-inset"
                    data-ink="fill"
                    key={at}
                    ref={inkRef(color)}
                />
            ))}
        </span>
    );
}
