import { Icon, type IconName } from '@mandor/icons';

type EmptyRowProps = {
    description: string;
    icon: IconName;
    title: string;
};

/**
 * An empty section of the lateral, said in up to two lines: cut at one, what it says is lost at
 * the size the lateral opens with. It carries no way out: the lateral is narrow, the section
 * header already holds the button that fills it, and a second one here would be the same action
 * twice.
 */
export function EmptyRow({ description, icon, title }: EmptyRowProps) {
    return (
        <p
            className="flex min-h-0 min-w-0 items-start gap-gap-tight px-pad-panel py-pad-control text-xs text-text-secondary"
            data-part="empty-row"
            role="status"
        >
            <span aria-hidden="true">
                <Icon name={icon} size="sm" />
            </span>
            <span className="line-clamp-2">
                <span className="text-text-primary">{title}</span>
                <span> · {description}</span>
            </span>
        </p>
    );
}
