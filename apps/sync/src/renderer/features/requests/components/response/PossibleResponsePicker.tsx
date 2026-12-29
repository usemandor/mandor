import { useMessages } from '@mandor/i18n';
import { cn, Select } from '@mandor/ui';

import { exampleTint, exampleTone } from '../../lib/example-tone.js';
import type { PossibleResponse } from '../../lib/possible-responses.js';

type PossibleResponsePickerProps = {
    onChoose: (id: string) => void;
    responses: readonly PossibleResponse[];
    shown: PossibleResponse;
};

/**
 * The example in sight as the pill its status wears in an answer, and the rest behind it, under
 * the name of where each is written: the request, or the collection or folder it comes from.
 */
export function PossibleResponsePicker({
    onChoose,
    responses,
    shown,
}: PossibleResponsePickerProps) {
    const labels = useMessages('requests');
    const { status } = shown.example;
    const groups = Map.groupBy(responses, ({ level }) => level?.name ?? labels('possibleOwn'));

    return (
        <Select
            className={cn(
                'h-control-xs max-w-2/3 rounded-sm border-transparent px-2 text-xs font-semibold',
                'enabled:hover:border-transparent aria-expanded:border-transparent',
                exampleTone(status),
                exampleTint(status),
            )}
            fitChosen
            label={labels('possibleResponses')}
            onValueChange={onChoose}
            options={[...groups].map(([label, written]) => ({
                label,
                options: written.map(({ example, id }) => ({
                    label: `${example.status} ${example.name}`,
                    value: id,
                })),
            }))}
            value={shown.id}
        />
    );
}
