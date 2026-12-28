import { Icon, type IconName } from '@mandor/icons';

type PlaceRowProps = {
    icon: IconName;
    /** The workspace, and where in it. */
    place: string;
};

/** Where the files under it sit. A line of a list that is no choice of it. */
export function PlaceRow({ icon, place }: PlaceRowProps) {
    return (
        <div
            className="flex h-row min-w-0 items-center gap-gap-icon-text px-pad-control text-xs text-text-secondary"
            data-part="place-row"
            role="presentation"
        >
            <Icon name={icon} size="sm" />
            <span className="min-w-0 truncate">{place}</span>
        </div>
    );
}
