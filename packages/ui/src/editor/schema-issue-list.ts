/** One rule a value broke, as the list shows it: already said in the words of the mounter. */
export type SchemaIssueRow = {
    /** The rule of JSON Schema that refused the value: `type`, `required`, `minimum`… */
    keyword: string;
    message: string;
    /** What the rule was given to judge with: its limit, the type it wanted, what it got. */
    params: Readonly<Record<string, string>>;
    /** Where the value broke the rule, as a JSON Pointer; the root is `''`. */
    path: string;
    /** Where the rule sits in the text of the schema, as a JSON Pointer. */
    schemaPath: string;
};

/** The broken rules of one value and the words the dock says around them. */
export type SchemaIssueList = {
    /** Set before what the rule asked. */
    expected: string;
    /** Says the line of the schema a rule is written on. */
    line: (line: number) => string;
    /** Set before what the value had. */
    received: string;
    /** Names the line between the region and the dock, for whoever moves it from the keyboard. */
    resize: string;
    rows: readonly SchemaIssueRow[];
    /** What the list judges and how much it found, as the band over it says. */
    title: string;
};

/** What tells a problem from the others: where it broke, which rule, and what it says. */
export function issueKeyOf(issue: SchemaIssueRow): string {
    return `${issue.path} ${issue.schemaPath} ${issue.message}`;
}
