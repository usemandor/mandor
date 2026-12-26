import { useMessages } from '@mandor/i18n';
import { IconButton, SearchInput } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { SheetBar } from '../../../sheet/components/list/SheetBar.js';

type ChoiceTreeToolbarProps = PropsWithChildren<{
    allFolded: boolean;
    needle: string;
    onFoldAll: () => void;
    onNeedleChange: (needle: string) => void;
}>;

/**
 * The band above the tree: what the caller puts first, then the filter, which takes what is left,
 * and the one button that folds every branch or opens them all.
 */
export function ChoiceTreeToolbar({
    allFolded,
    children,
    needle,
    onFoldAll,
    onNeedleChange,
}: ChoiceTreeToolbarProps) {
    const messages = useMessages('choice');

    return (
        <SheetBar>
            {children}
            <SearchInput
                className="h-control flex-1"
                label={messages('filter')}
                onValueChange={onNeedleChange}
                placeholder={messages('filter')}
                value={needle}
            />
            <IconButton
                icon={allFolded ? 'expand-all' : 'collapse-all'}
                label={messages(allFolded ? 'expand' : 'collapse')}
                onClick={onFoldAll}
                size="md"
            />
        </SheetBar>
    );
}
