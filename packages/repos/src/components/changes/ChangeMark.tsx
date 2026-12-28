import { useMessages } from '@mandor/i18n';
import { Icon, type IconName } from '@mandor/icons';
import type { ChangeFile } from '@mandor/ipc';
import { cn } from '@mandor/ui';

type MarkLook = { icon: IconName; tone: string };

const MARKS: Readonly<Record<ChangeFile['mark'], MarkLook>> = {
    added: { icon: 'change-added', tone: 'text-text-success' },
    modified: { icon: 'change-modified', tone: 'text-text-warning' },
    deleted: { icon: 'change-deleted', tone: 'text-text-error' },
    moved: { icon: 'change-moved', tone: 'text-text-secondary' },
};

type ChangeMarkProps = { mark: ChangeFile['mark'] };

/** What was done to a file. */
export function ChangeMark({ mark }: ChangeMarkProps) {
    const messages = useMessages('changes');
    const { icon, tone } = MARKS[mark];
    const word = messages(`mark.${mark}`);

    return (
        <span
            aria-label={word}
            className={cn('flex shrink-0 items-center', tone)}
            data-part="change-mark"
            role="img"
            title={word}
        >
            <Icon name={icon} size="sm" />
        </span>
    );
}
