import { CircleSlashIcon, Icon } from '@mandor/icons';
import { IncomingMessageMark } from '@mandor/shell';
import { Checkbox, cn, MethodMark, RowLabel, RowNote, TreeRow, TreeRowIndent } from '@mandor/ui';

import { LineMark } from '../../../sheet/components/list/LineMark.js';
import type { ChoiceNode, ChoiceState } from '../../lib/choice-state.js';

type ChoiceTreeRowProps = {
    node: ChoiceNode;
    onToggle: () => void;
    state: ChoiceState;
    /** The line that holds every other. */
    top: boolean;
};

const CHECKED = {
    checked: true,
    mixed: 'indeterminate',
    unchecked: false,
} as const satisfies Record<ChoiceState, boolean | 'indeterminate'>;

const HEARD = {
    checked: true,
    mixed: 'mixed',
    unchecked: false,
} as const satisfies Record<ChoiceState, boolean | 'mixed'>;

/**
 * One node of a choice, drawn as a line of the tree it sits in: the checkbox, the verb or the
 * glyph, and the name. A node that can never be chosen keeps its line, with a vetoed glyph in the
 * place of the box. Why it cannot, or what it loses on the way in, is said at the end of the line:
 * the warning goes where the choice is made.
 *
 * Folding, and choosing with the keyboard or a press on a leaf, are the tree's. The checkbox is
 * the same choice under the pointer, and stays out of the tab order: the row is where the
 * tabulator lands, and a stop inside every row would walk the whole tree one box at a time.
 */
export function ChoiceTreeRow({ node, onToggle, state, top }: ChoiceTreeRowProps) {
    const barred = node.reason !== undefined;
    // Why a node is barred, or else what it loses on the way in.
    const words = node.reason ?? node.note ?? '';

    return (
        <TreeRow
            checked={barred ? undefined : HEARD[state]}
            description={words === '' ? undefined : words}
            unavailable={barred ? true : undefined}
        >
            <LineMark>
                <ChoiceBox barred={barred} label={node.label} onToggle={onToggle} state={state} />
            </LineMark>
            <TreeRowIndent>
                <ChoiceGlyph dimmed={barred} node={node} />
                <RowLabel
                    className={cn(
                        top && 'font-semibold',
                        (barred || state === 'unchecked') && 'text-text-secondary',
                    )}
                >
                    {node.label}
                </RowLabel>
            </TreeRowIndent>
            <ChoiceNote words={words} />
        </TreeRow>
    );
}

function ChoiceBox({
    barred,
    label,
    onToggle,
    state,
}: {
    barred: boolean;
    label: string;
    onToggle: () => void;
    state: ChoiceState;
}) {
    if (barred) {
        return <CircleSlashIcon />;
    }

    return (
        <Checkbox
            checked={CHECKED[state]}
            label={label}
            onCheckedChange={onToggle}
            onClick={(event) => {
                event.stopPropagation();
            }}
        />
    );
}

/**
 * What says what the node is: the verb of a request, in a slot as wide for every row so the
 * names stay in one column, or the glyph of its kind.
 */
function ChoiceGlyph({ dimmed, node }: { dimmed: boolean; node: ChoiceNode }) {
    if (node.mark !== undefined) {
        return (
            <span className={cn('flex w-11 shrink-0 items-center', dimmed && 'opacity-55')}>
                <MethodMark compact method={node.mark} />
            </span>
        );
    }

    if (node.direction === 'incoming' && node.transport !== undefined) {
        return (
            <span className={cn('flex shrink-0 items-center', dimmed && 'opacity-55')}>
                <IncomingMessageMark transport={node.transport} />
            </span>
        );
    }

    if (node.icon === null) {
        return null;
    }

    return (
        <span
            className={cn(
                'flex shrink-0 items-center',
                // The mark of a connection brings its own colour: a class would paint over it.
                node.transport === undefined && 'text-text-secondary',
                dimmed && 'opacity-55',
            )}
            data-part="line-icon"
            data-transport={node.transport}
        >
            <Icon name={node.icon} />
        </span>
    );
}

function ChoiceNote({ words }: { words: string }) {
    if (words === '') {
        return null;
    }

    return <RowNote words={words} />;
}
