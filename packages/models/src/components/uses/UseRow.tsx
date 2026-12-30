import { Button, ListRow, MethodMark, RowLabel } from '@mandor/ui';

import { useOpenUse } from '../../hooks/useOpenUse.js';
import { useSaidPlaces, type SaidPlace } from '../../hooks/useSaidPlaces.js';
import { asksAside } from '../../lib/asks-aside.js';
import type { UseLine } from '../../lib/model-use-groups.js';

type UseRowProps = { line: UseLine };

/**
 * One thing that uses the model: its verb, its name and where in it. Pressing it opens it on the
 * first place that calls the model; with several, each place takes to its own.
 */
export function UseRow({ line }: UseRowProps) {
    const open = useOpenUse();

    return (
        <ListRow
            className="mx-gap-tight rounded-md px-pad-control"
            onSelect={(activation) => {
                open(line.target, line.places[0]?.spot, asksAside(activation));
            }}
            selected={false}
        >
            <UseVerb mark={line.mark} />
            <RowLabel>{line.name}</RowLabel>
            <UseWhere line={line} />
        </ListRow>
    );
}

function UseVerb({ mark }: { mark: string | undefined }) {
    if (mark === undefined) {
        return null;
    }

    return <MethodMark compact method={mark} />;
}

/** The places of the thing that call the model: one is said, several are pressed one by one. */
function UseWhere({ line }: UseRowProps) {
    const places = useSaidPlaces(line);

    if (places.length < 2) {
        return (
            <span className="ms-auto max-w-2/3 min-w-0 truncate text-xs text-text-secondary">
                {places[0]?.said}
            </span>
        );
    }

    return (
        <span className="ms-auto flex max-w-2/3 min-w-0 items-center gap-gap-control overflow-hidden">
            {places.map((place) => (
                <UsePlaceButton key={place.said} line={line} place={place} />
            ))}
        </span>
    );
}

function UsePlaceButton({ line, place }: { line: UseLine; place: SaidPlace }) {
    const open = useOpenUse();

    return (
        <Button
            className="min-w-0 px-0 text-xs text-text-secondary"
            onClick={(event) => {
                // The row under it goes to the first place.
                event.stopPropagation();
                open(line.target, place.spot, asksAside(event));
            }}
            size="sm"
            variant="link"
        >
            <span className="min-w-0 truncate">{place.said}</span>
        </Button>
    );
}
