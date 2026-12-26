import { useMessages } from '@mandor/i18n';
import { LoadingIcon } from '@mandor/icons';
import { StatusText, Tree } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { SheetList } from '../../../sheet/components/list/SheetList.js';
import type { ChoiceView } from '../../hooks/useChoiceView.js';
import { countOf, stateOf, toggle, type ChoiceNode } from '../../lib/choice-state.js';
import { ChoiceTreeRow } from './ChoiceTreeRow.js';
import { ChoiceTreeToolbar } from './ChoiceTreeToolbar.js';

type ChoiceTreeProps = PropsWithChildren<{
    chosen: ReadonlySet<string>;
    /** What the tree is called to a reader of the screen. */
    label: string;
    /** Something is being read: the tree is not there yet, and the list says so. */
    loading: boolean;
    onChange: (chosen: Set<string>) => void;
    view: ChoiceView;
}>;

/**
 * A tree to choose from, with a checkbox on every node and the whole of it on top. A branch is
 * checked, unchecked or mixed by what it holds, and one press on its box marks or clears the whole
 * branch. A press on a branch folds it, as in the lateral; space marks it. A press on a leaf
 * marks it. The chevron of every branch is drawn, and the band above the list filters it and
 * folds it all at once. The list keeps one height whatever is folded or filtered.
 *
 * The choice is the caller's: the set of chosen ids comes in and is handed back whole at every
 * change. What stands before the filter in the band is the caller's too.
 */
export function ChoiceTree({ children, chosen, label, loading, onChange, view }: ChoiceTreeProps) {
    // A node with nothing to choose says nothing, whether a box or the row itself was pressed.
    const choose = (node: ChoiceNode): void => {
        if (countOf(node, chosen).total > 0) {
            onChange(toggle(chosen, node));
        }
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-gap-bar" data-part="choice-tree">
            <ChoiceTreeToolbar
                allFolded={view.allFolded}
                needle={view.needle}
                onFoldAll={view.foldAll}
                onNeedleChange={view.setNeedle}
            >
                {children}
            </ChoiceTreeToolbar>
            <SheetList>
                <ChoiceTreeBody
                    chosen={chosen}
                    label={label}
                    loading={loading}
                    onChoose={choose}
                    view={view}
                />
            </SheetList>
        </div>
    );
}

function ChoiceTreeBody({
    chosen,
    label,
    loading,
    onChoose,
    view,
}: {
    chosen: ChoiceTreeProps['chosen'];
    label: ChoiceTreeProps['label'];
    loading: boolean;
    onChoose: (node: ChoiceNode) => void;
    view: ChoiceView;
}) {
    const messages = useMessages('choice');

    if (loading) {
        return (
            <span className="m-auto flex items-center text-text-secondary" data-spin>
                <LoadingIcon />
                <span className="sr-only">{messages('loading')}</span>
            </span>
        );
    }

    if (view.empty) {
        return (
            <StatusText className="m-auto text-text-secondary">
                {messages('nothingNamed')}
            </StatusText>
        );
    }

    return (
        <Tree
            chevrons
            flat
            label={label}
            lines={view.lines}
            onActivate={(id, activation) => {
                const line = view.lines.find((one) => one.id === id);

                if (line === undefined) {
                    return;
                }

                if (line.expanded === undefined || activation.space === true) {
                    onChoose(line.node);

                    return;
                }

                view.fold(id, !line.expanded);
            }}
            onExpandedChange={view.fold}
        >
            {view.lines.map(({ id, level, node }) => (
                <ChoiceTreeRow
                    key={id}
                    node={node}
                    onToggle={() => {
                        onChoose(node);
                    }}
                    state={stateOf(node, chosen)}
                    top={level === 1}
                />
            ))}
        </Tree>
    );
}
