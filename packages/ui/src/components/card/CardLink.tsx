import type { ComponentProps } from 'react';

type CardLinkProps = Omit<ComponentProps<'button'>, 'className' | 'type'>;

/**
 * A line of a card that takes the person somewhere: a button as wide as the card. The pointer and
 * the keyboard light it the way they light a row of a list, with no line drawn around it.
 */
export function CardLink(props: CardLinkProps) {
    return (
        <button
            {...props}
            className="flex min-h-crumb w-full cursor-pointer items-center gap-gap-icon-text rounded-md border border-transparent ps-2.5 pe-1 text-start text-sm text-text-secondary transition-colors duration-fast ease-out hover:veil hover:text-text-primary"
            data-part="card-link"
            type="button"
        />
    );
}
