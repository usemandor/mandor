import { useMessages } from '@mandor/i18n';
import type { CollectionItemNode } from '@mandor/schema';
import { MenuFilter, MenuLabel } from '@mandor/ui';
import { useState } from 'react';

import { foldedText } from '../../lib/folded-text.js';
import type { CalledResponse } from '../../lib/shared-calls.js';
import { SharedChoice } from './SharedChoice.js';

/** Beyond this many, the list is narrowed by typing. */
const UNFILTERED = 10;

type SharedChoicesProps = {
    callers: readonly CollectionItemNode[];
    responses: readonly (CalledResponse & { title: string })[];
    onChoose: (response: CalledResponse) => void;
};

/** The shared responses of the workspace, as lines of a menu. */
export function SharedChoices({ callers, responses, onChoose }: SharedChoicesProps) {
    const labels = useMessages('requests');
    const [typed, setTyped] = useState('');
    const wanted = foldedText(typed);
    const shown = responses.filter((response) =>
        foldedText(`${response.status} ${response.title}`).includes(wanted),
    );

    return (
        <>
            <SharedFilter count={responses.length} onValueChange={setTyped} value={typed} />
            <MenuLabel>{labels('sharedResponses')}</MenuLabel>
            {shown.map((response) => (
                <SharedChoice
                    callers={callers}
                    key={response.name}
                    onChoose={onChoose}
                    response={response}
                />
            ))}
        </>
    );
}

type SharedFilterProps = {
    count: number;
    onValueChange: (value: string) => void;
    value: string;
};

function SharedFilter({ count, onValueChange, value }: SharedFilterProps) {
    const labels = useMessages('requests');

    if (count <= UNFILTERED) {
        return null;
    }

    return (
        <MenuFilter label={labels('filterShared')} onValueChange={onValueChange} value={value} />
    );
}
