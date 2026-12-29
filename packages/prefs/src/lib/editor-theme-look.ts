import type { CodeSpan, EditorTheme } from '@mandor/ui';

/** The roles whose colours tell a theme from another at a glance, in the order of their dots. */
const DOT_ROLES = ['keyword', 'string', 'number', 'fn'] as const;

/** The colours of the dots of a theme. */
export function themeDots(theme: EditorTheme): string[] {
    return DOT_ROLES.map((role) => theme[role]);
}

/** A few lines of a body and of a script, each piece in the colour its role has in a theme. */
export function themeSample(
    theme: EditorTheme,
    words: { comment: string; name: string },
): CodeSpan[][] {
    function span(color: string, text: string): CodeSpan {
        return { color, text };
    }

    const brace = theme.brackets[0] ?? theme.text;
    const colon = span(theme.text, ': ');
    const comma = span(theme.text, ',');

    return [
        [span(brace, '{')],
        [span(theme.comment, `  // ${words.comment}`)],
        [span(theme.key, '  "name"'), colon, span(theme.string, `"${words.name}"`), comma],
        [span(theme.key, '  "price"'), colon, span(theme.number, '42.5')],
        [span(brace, '}')],
        [
            span(theme.storage, 'const '),
            span(theme.declared, 'body'),
            span(theme.op, ' = '),
            span(theme.var, 'mandor'),
            span(theme.text, '.'),
            span(theme.fn, 'json'),
            span(brace, '()'),
            span(theme.text, ';'),
        ],
    ];
}
