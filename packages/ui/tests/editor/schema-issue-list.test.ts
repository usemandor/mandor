import { describe, expect, it } from 'vitest';

import { issueKeyOf } from '../../src/editor/schema-issue-list.js';

const ISSUE = {
    keyword: 'required',
    message: "required property 'id' is missing",
    params: { property: 'id' },
    path: '',
    schemaPath: '/required',
};

describe('issueKeyOf', () => {
    it('tells two problems of one rule apart by what they say', () => {
        const other = { ...ISSUE, message: "required property 'name' is missing" };

        expect(issueKeyOf(other)).not.toBe(issueKeyOf(ISSUE));
        expect(issueKeyOf({ ...ISSUE })).toBe(issueKeyOf(ISSUE));
    });
});
