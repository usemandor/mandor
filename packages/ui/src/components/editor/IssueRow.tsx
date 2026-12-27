import { ChevronRightIcon } from '@mandor/icons';

import type { IssueFacts, IssuePair } from '../../editor/issue-facts.js';
import {
    issueKeyOf,
    type SchemaIssueList,
    type SchemaIssueRow,
} from '../../editor/schema-issue-list.js';
import { valuePathOf } from '../../editor/value-path.js';
import { Badge } from '../indicator/Badge.js';
import { ListRow } from '../row/ListRow.js';
import { RowLabel } from '../row/RowLabel.js';

type IssueRowProps = {
    factsOf: (issue: SchemaIssueRow) => IssueFacts;
    issue: SchemaIssueRow | undefined;
    issues: SchemaIssueList;
    onPick: (issue: SchemaIssueRow) => void;
    picked: string | null;
};

/** One rule broken: where and which on the first line, what it asked against what came under it. */
export function IssueRow({ factsOf, issue, issues, onPick, picked }: IssueRowProps) {
    if (issue === undefined) {
        return null;
    }

    const facts = factsOf(issue);

    return (
        <ListRow
            density="pair"
            onSelect={() => {
                onPick(issue);
            }}
            selected={picked === issueKeyOf(issue)}
        >
            <span className="flex min-w-0 flex-1 flex-col gap-gap-tight" data-part="schema-issue">
                <span className="flex min-w-0 items-center gap-gap-control">
                    <IssuePath pointer={issue.path} />
                    <Badge className="ms-auto shrink-0 font-mono">{issue.keyword}</Badge>
                    <IssueLine facts={facts} issues={issues} />
                </span>
                <IssueVerdict issues={issues} message={issue.message} pair={facts.pair} />
            </span>
        </ListRow>
    );
}

type IssuePathProps = { pointer: string };

/**
 * Where in the value, the way code reaches it: the way there in the quiet ink and the step that
 * broke in the strong one, so `$.data.expire` reads as `expire`, inside `data`.
 */
function IssuePath({ pointer }: IssuePathProps) {
    const path = valuePathOf(pointer);

    return (
        <span className="min-w-0 truncate font-mono text-xs" data-part="schema-issue-path">
            <span className="text-text-secondary">{path.trail}</span>
            <span className="font-semibold text-text-primary">{path.leaf}</span>
        </span>
    );
}

type IssueLineProps = { facts: IssueFacts; issues: SchemaIssueList };

/** The line of the schema the rule is on, for a reader who looks for it by number. */
function IssueLine({ facts, issues }: IssueLineProps) {
    if (facts.line === undefined) {
        return null;
    }

    return (
        <span
            className="shrink-0 font-mono text-2xs tabular-nums text-text-secondary"
            data-part="schema-issue-line"
        >
            {issues.line(facts.line)}
        </span>
    );
}

type IssueVerdictProps = {
    issues: SchemaIssueList;
    message: string;
    pair: IssuePair | undefined;
};

/**
 * The second line of a row: what the rule asked against what came, or the message where there
 * is no such pair. The message names the row either way, so a reader hears it in words.
 */
function IssueVerdict({ issues, message, pair }: IssueVerdictProps) {
    if (pair === undefined) {
        return <RowLabel className="text-xs text-text-secondary">{message}</RowLabel>;
    }

    return (
        <span
            className="flex min-w-0 items-center gap-gap-icon-text text-xs"
            data-part="schema-issue-verdict"
        >
            <RowLabel className="sr-only">{message}</RowLabel>
            <span className="shrink-0 text-text-secondary">{issues.expected}</span>
            <Badge className="min-w-0 max-w-1/3 font-mono" tone="success">
                <span className="min-w-0 truncate">{pair.expected}</span>
            </Badge>
            <ChevronRightIcon className="text-text-secondary" size="sm" />
            <span className="shrink-0 text-text-secondary">{issues.received}</span>
            <Badge className="min-w-0 max-w-1/3 font-mono" tone="warning">
                <span className="min-w-0 truncate">{pair.received}</span>
            </Badge>
            <IssueValue value={pair.value} />
        </span>
    );
}

/** The value as it came, when it says more than what came: `1735689600` after `integer`. */
function IssueValue({ value }: { value: string | undefined }) {
    if (value === undefined) {
        return null;
    }

    return (
        <span
            className="min-w-0 truncate font-mono text-text-secondary"
            data-part="schema-issue-value"
        >
            {value}
        </span>
    );
}
