import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { IssueRow } from '../../../src/components/editor/IssueRow.js';
import { RowList } from '../../../src/components/row/RowList.js';
import { issueKeyOf } from '../../../src/editor/schema-issue-list.js';

const ISSUE = {
    keyword: 'required',
    message: "required property 'id' is missing",
    params: { property: 'id' },
    path: '',
    schemaPath: '/required',
};

const WORDS = {
    expected: 'expected',
    line: (line: number) => `Ln ${String(line)}`,
    received: 'received',
    resize: 'Resize',
    rows: [ISSUE],
    title: 'Problems',
};

describe('IssueRow', () => {
    it('is marked as the one taken, and hands its rule back when taken', () => {
        const onPick = vi.fn();

        render(
            <RowList label="Problems">
                <IssueRow
                    factsOf={() => ({ line: 5, pair: undefined })}
                    issue={ISSUE}
                    issues={WORDS}
                    onPick={onPick}
                    picked={issueKeyOf(ISSUE)}
                />
            </RowList>,
        );

        const row = screen.getByRole('option', { name: ISSUE.message });

        fireEvent.click(row);

        expect(row).toHaveAttribute('aria-selected', 'true');
        expect(row).toHaveTextContent('Ln 5');
        expect(onPick).toHaveBeenCalledWith(ISSUE);
    });
});
