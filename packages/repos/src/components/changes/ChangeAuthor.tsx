import { useMessages } from '@mandor/i18n';

type ChangeAuthorProps = { author: string; mine: boolean };

/** Who made a change: their initial and their name, or that it was you. */
export function ChangeAuthor({ author, mine }: ChangeAuthorProps) {
    const messages = useMessages('changes');
    const name = mine ? messages('you') : author;

    return (
        <span className="flex min-w-0 items-center gap-gap-tight" data-part="change-author">
            <span
                aria-hidden
                className="flex size-4 shrink-0 items-center justify-center rounded-full bg-surface-control text-2xs font-semibold text-text-primary"
            >
                {name.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 truncate">{name}</span>
        </span>
    );
}
