import { getNodeValue, parseTree, type Node, type ParseError } from 'jsonc-parser';

import { compileSchema } from '../compile-schema/compile-schema.js';
import { nestsTooDeep } from '../json-nesting/json-nesting.js';
import { maskedTemplates, templateRanges } from '../template-mask/template-mask.js';
import { closestRangeOf, textNodeAt, type TextRange } from '../text-range/range-of-pointer.js';
import type { SchemaIssue } from '../validate-value/schema-issue.js';
import { validateValue } from '../validate-value/validate-value.js';

/** JSONC, the way a payload is written: comments and a tolerated trailing comma pass. */
const PARSE_OPTIONS = { allowTrailingComma: true };

/** One refusal of the checker, carried to the place in the text that earned it. */
export type TemplateIssue = SchemaIssue & {
    from: number;
    to: number;
};

/** The values that hold others: what they owe is about their members, never about a template. */
const CONTAINERS: ReadonlySet<string> = new Set(['array', 'object']);

/**
 * The rules that judge the keys of an object, not the values under them: a template stands for a
 * value and never for a key, so a key no rule allows is refused whatever it holds.
 */
const KEY_RULES: ReadonlySet<string> = new Set([
    'additionalProperties',
    'dependencies',
    'dependentRequired',
    'maxProperties',
    'minProperties',
    'propertyNames',
    'required',
    'unevaluatedProperties',
]);

/**
 * The tree of a text bound for the wire, with every template masked; nothing where the parser
 * cannot read the text whole, or where it nests past what a document is read at.
 */
export function templateTree(text: string): Node | undefined {
    const masked = maskedTemplates(text);
    const errors: ParseError[] = [];

    if (nestsTooDeep(masked)) {
        return undefined;
    }

    const root = parseTree(masked, errors, PARSE_OPTIONS);

    return errors.length > 0 ? undefined : root;
}

function overlaps(range: TextRange, template: TextRange): boolean {
    return range.from < template.to && template.from < range.to;
}

/**
 * Whether an issue judges the key and not its value. `unevaluatedProperties` also refuses a key
 * a branch names (`$ref`, `allOf`) when its value fails that branch: then another issue speaks
 * of the same place, and the refusal is about the value like that one.
 */
function judgesKey(issue: SchemaIssue, issues: readonly SchemaIssue[]): boolean {
    if (issue.keyword !== 'unevaluatedProperties') {
        return KEY_RULES.has(issue.keyword);
    }

    return !issues.some((other) => other !== issue && other.path === issue.path);
}

/** Whether an issue speaks of a value a template stands for, which only the send will know. */
function aboutTemplate(
    root: Node,
    issue: SchemaIssue,
    issues: readonly SchemaIssue[],
    templates: readonly TextRange[],
): boolean {
    const node = textNodeAt(root, issue.path);
    const range = closestRangeOf(root, issue.path);

    return (
        !judgesKey(issue, issues) &&
        !CONTAINERS.has(String(node?.type)) &&
        templates.some((template) => overlaps(range, template))
    );
}

/**
 * What a text bound for the wire owes the schema: one refusal per offending field, carried to
 * the place in the text that earned it. A body the parser cannot read answers nothing — the
 * syntax linter is already speaking — and a template is never a refusal, because it stands for
 * whatever the schema asks for, bare or quoted, alone or inside a string: masked, it reads as a
 * value of its own width. An object holding one still owes its keys, and a key no rule allows is
 * refused even when a template is its value. The values are never resolved here: what this
 * answers is what the text itself can promise.
 */
export function validateTemplateText(schemaText: string, text: string): TemplateIssue[] {
    if (schemaText.trim() === '') {
        return [];
    }

    const root = templateTree(text);

    if (root === undefined) {
        return [];
    }

    const compiled = compileSchema(schemaText);

    if (!compiled.ok) {
        return [];
    }

    const templates = templateRanges(text);
    // What could not be checked marks nothing: the editor refuses only what it saw.
    const issues = validateValue(compiled.schema, getNodeValue(root)) ?? [];

    return issues.flatMap((issue) => {
        if (aboutTemplate(root, issue, issues, templates)) {
            return [];
        }

        const range = closestRangeOf(root, issue.path);

        return [{ ...issue, from: range.from, to: range.to }];
    });
}
