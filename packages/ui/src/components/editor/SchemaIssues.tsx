import { useMemo, useRef, useState, type PropsWithChildren } from 'react';

import { issueFactsIn } from '../../editor/issue-facts.js';
import {
    issueKeyOf,
    type SchemaIssueList,
    type SchemaIssueRow,
} from '../../editor/schema-issue-list.js';
import { useRowWindow } from '../../hooks/useRowWindow.js';
import { scaleTokenValues } from '../../styles/token-scale-values.js';
import { RowList } from '../row/RowList.js';
import { SplitHalf } from '../split/SplitHalf.js';
import { SplitPane } from '../split/SplitPane.js';
import { IssueRow } from './IssueRow.js';

/** The region over the dock keeps three quarters of the height to begin with. */
const REGION_SHARE = 75;

/** A row of the dock is one of two lines, at either density. */
const ISSUE_HEIGHT = Number.parseFloat(scaleTokenValues['mandor-height-row-pair']);

/**
 * The share the user last set, for as long as the window lives: every schema that docks its
 * problems stands the dock at the same height, the way the dock of the activity does.
 */
let regionShare = REGION_SHARE;

type SchemaIssuesProps = PropsWithChildren<{
    /** What the value breaks; with nothing broken, or nothing judged, the dock is closed. */
    issues: SchemaIssueList | undefined;
    /** The text of the value the schema judged, read for what came where a rule broke. */
    judged: string | undefined;
    /** Picks the rule behind a row, which the mounter shows in the editor of the schema. */
    onPick: (issue: SchemaIssueRow) => void;
    /** The text of the schema, read for the line each rule is written on. */
    schema: string;
}>;

/**
 * The region it is written around, with the rules of a schema one value breaks docked under it.
 * The dock is a panel of its own: its band says whose value it is and how many problems there
 * are, and the line over it moves. Each row reads where in the value and which rule, and under
 * that what the rule asked against what came, with the value as it came; a rule with no such
 * pair says itself in words. Taking a row shows the rule in the schema. A value that keeps every
 * rule docks nothing, and the region takes the whole height without being drawn anew.
 */
export function SchemaIssues({ children, issues, judged, onPick, schema }: SchemaIssuesProps) {
    const [share, setShare] = useState(regionShare);

    return (
        <SplitPane
            className="min-h-0 flex-1"
            collapsed={issues === undefined || issues.rows.length === 0}
            direction="column"
            label={issues?.resize ?? ''}
            max={85}
            onValueChange={(next) => {
                regionShare = next;
                setShare(next);
            }}
            value={share}
        >
            <SplitHalf>{children}</SplitHalf>
            <IssuesHalf issues={issues} judged={judged} onPick={onPick} schema={schema} />
        </SplitPane>
    );
}

type IssuesHalfProps = Omit<SchemaIssuesProps, 'children'>;

/** The half of the dock exists only while the value breaks something. */
function IssuesHalf({ issues, judged, onPick, schema }: IssuesHalfProps) {
    if (issues === undefined || issues.rows.length === 0) {
        return null;
    }

    return (
        <SplitHalf>
            <section
                aria-label={issues.title}
                className="flex h-full min-h-0 flex-col"
                data-part="schema-issues"
            >
                <h3 className="flex h-section shrink-0 items-center gap-gap-icon-text px-pad-panel text-sm font-semibold text-text-primary">
                    <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-solid-warning"
                        data-part="schema-issues-dot"
                    />
                    {issues.title}
                </h3>
                <IssueList issues={issues} judged={judged} onPick={onPick} schema={schema} />
            </section>
        </SplitHalf>
    );
}

type IssueListProps = Omit<IssuesHalfProps, 'issues'> & { issues: SchemaIssueList };

/**
 * The rows of the dock; the one taken last stays marked, so the reader knows which rule shows.
 * Only the rows on screen are drawn: a large payload breaks its rules by the thousand, and the
 * arrows, Home and End still walk all of them.
 */
function IssueList({ issues, judged, onPick, schema }: IssueListProps) {
    const [picked, setPicked] = useState<string | null>(null);
    const factsOf = useMemo(() => issueFactsIn(schema, judged), [judged, schema]);
    const scroller = useRef<HTMLDivElement>(null);
    const view = useRowWindow({
        count: issues.rows.length,
        keyOf: (index) => {
            const issue = issues.rows[index];

            return issue === undefined ? index : issueKeyOf(issue);
        },
        rowHeight: ISSUE_HEIGHT,
        scroller: () => scroller.current,
    });

    function pick(issue: SchemaIssueRow): void {
        setPicked(issueKeyOf(issue));
        onPick(issue);
    }

    return (
        <div
            className="min-h-0 flex-1 overflow-y-auto pb-gap-tight"
            data-part="schema-issues-list"
            ref={scroller}
        >
            <div data-part="schema-issues-viewport" data-total-size={`${String(view.total)}px`}>
                <RowList
                    count={issues.rows.length}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="schema-issues-window"
                    label={issues.title}
                    scrollTo={view.scrollTo}
                >
                    {view.drawn.map(({ index, key }) => (
                        <IssueRow
                            factsOf={factsOf}
                            issue={issues.rows[index]}
                            issues={issues}
                            key={key}
                            onPick={pick}
                            picked={picked}
                        />
                    ))}
                </RowList>
            </div>
        </div>
    );
}
