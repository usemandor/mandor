import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CODE_RULES } from '../../../src/editor/monaco/code-rules.js';
import { constructionOptions } from '../../../src/editor/monaco/construction-options.js';
import { editorTheme } from '../../../src/editor/monaco/editor-theme.js';
import { GITHUB, type GithubRole } from '../../../src/editor/monaco/github-palette.js';
import { MARKDOWN_RULES } from '../../../src/editor/monaco/markdown-rules.js';
import '../../../src/editor/monaco/monaco-setup.js';
import type { ThemeRule } from '../../../src/editor/monaco/theme-rule.js';
import { WINDOW_THEMES, type WindowTheme } from '../../../src/editor/window-theme.js';
import { colorOf, paintedCode } from '../../support/painted-code.js';

/** What Monaco draws each theme on. */
const GROUND: Record<WindowTheme, string> = {
    dark: '1e1e1e',
    'dark-contrast': '000000',
    light: 'fffffe',
    'light-contrast': 'ffffff',
};

/** Each language of the editor with a line of it, and what some pieces of the line are. */
const SAMPLES: readonly [language: string, text: string, pieces: Record<string, GithubRole>][] = [
    [
        'jsonc',
        '{"id": "a", "n": 2, "ok": true, "v": {{value}}} // note',
        {
            '"id"': 'tag',
            '"a"': 'string',
            '2': 'constant',
            true: 'constant',
            '{{value}}': 'text',
            '// note': 'comment',
            ',': 'text',
        },
    ],
    [
        'json',
        '{"type": "object", "minimum": 1, "nullable": false}',
        { '"type"': 'tag', '"object"': 'string', '1': 'constant', false: 'constant' },
    ],
    [
        'script',
        "const id = make(true, 'a\\n'); // go",
        {
            const: 'keyword',
            id: 'constant',
            make: 'entity',
            true: 'constant',
            '\\n': 'constant',
            '// go': 'comment',
        },
    ],
    [
        'javascript',
        "await fetch('https://a.dev', { method: 'POST' });",
        { await: 'keyword', fetch: 'entity', "'https://a.dev'": 'string', method: 'text' },
    ],
    ['typescript', 'const n: Total = 2;', { const: 'keyword', Total: 'constant', '2': 'constant' }],
    [
        'graphql',
        'query($id: ID!) { user(id: $id, n: 2) { name } }',
        { query: 'keyword', $id: 'variable', user: 'text', '2': 'constant', ':': 'text' },
    ],
    [
        'xml',
        '<?xml v="1"?><a b="c">d &amp; e</a><!-- n -->',
        { xml: 'tag', a: 'tag', b: 'constant', '"c"': 'string', '&amp;': 'constant' },
    ],
    [
        'html',
        '<!DOCTYPE html><p class="x">y</p><!-- n -->',
        { p: 'tag', class: 'constant', '"x"': 'string' },
    ],
    [
        'yaml',
        'name: "a"\ncount: 2\nok: true\nplain: text # n',
        { name: 'tag', '"a"': 'string', '2': 'constant', true: 'constant', text: 'string' },
    ],
    ['binary', '00000000: 7B 0A  {.', { '00000000:': 'comment', '7B': 'constant', '{.': 'string' }],
    [
        'shell',
        "curl -X POST 'https://a.dev' $TOKEN # n",
        { curl: 'entity', '-X': 'constant', "'https://a.dev'": 'string', $TOKEN: 'variable' },
    ],
    ['bat', 'set A="b" %TOKEN%', { set: 'keyword', '%TOKEN%': 'variable' }],
    [
        'powershell',
        '$body = "a"; if ($true) { 2 }',
        { $body: 'variable', '"a"': 'string', if: 'keyword', '2': 'constant' },
    ],
    [
        'python',
        "@cache\ndef f():\n    return requests.post('a', timeout=2) # n",
        { '@cache': 'entity', def: 'keyword', "'": 'string', '2': 'constant', '# n': 'comment' },
    ],
    [
        'go',
        'func f() { if ok := true; ok { return "a", 2, nil } }',
        { func: 'keyword', true: 'constant', nil: 'constant', '"a"': 'string', '2': 'constant' },
    ],
    [
        'java',
        '@Override public boolean f() { return true; } // n',
        { '@Override': 'entity', public: 'keyword', true: 'constant', '// n': 'comment' },
    ],
    [
        'csharp',
        'var a = new HttpClient("b", null, 2);',
        { var: 'keyword', null: 'constant', '2': 'constant' },
    ],
    [
        'php',
        "<?php $ch = curl_init('a'); // n",
        { '<?php': 'keyword', $ch: 'variable', "'a'": 'string' },
    ],
    [
        'sql',
        "select count(*) from t where a = 'b' and c > 2",
        { select: 'keyword', count: 'entity', "'b'": 'string', '2': 'constant' },
    ],
    ['css', 'a.b { margin: 2px #fff }', { '2px': 'constant' }],
    ['swift', 'let a = 2 + 1 // n', { let: 'keyword', '2': 'constant', '+': 'keyword' }],
    ['ruby', 'def f; "a"; end # n', { def: 'keyword' }],
    ['rust', 'fn main() { let a = 2; }', { fn: 'keyword', '2': 'constant' }],
    ['kotlin', 'fun f() { val a = "b" }', { fun: 'keyword' }],
    ['dockerfile', 'FROM node:26 # n', { FROM: 'keyword' }],
    ['ini', '[a]\nb=c ; n', { b: 'keyword' }],
];

let shown: editor.IStandaloneCodeEditor;

async function wear(theme: WindowTheme): Promise<void> {
    document.documentElement.dataset['theme'] = theme;
    await vi.waitFor(() => {
        expect(shown.getDomNode()?.className).toContain(editorTheme(theme).base);
    });
}

function contrast(one: string, other: string): number {
    const [dim = 0, bright = 0] = [one, other]
        .map((color) => {
            const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((at) => {
                const channel = Number.parseInt(color.slice(at, at + 2), 16) / 255;

                return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
            });

            return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
        })
        .sort((left, right) => left - right);

    return bright / dim;
}

/** A script gets its grammar with its first document, as in the window. */
async function paint(text: string, language: string) {
    const model = editor.createModel('', language);

    try {
        return await paintedCode(text, language);
    } finally {
        model.dispose();
    }
}

beforeEach(() => {
    const host = document.body.appendChild(document.createElement('div'));

    shown = editor.create(
        host,
        constructionOptions({ ariaLabel: 'Editor', language: 'plaintext', options: {} }),
    );
});

afterEach(() => {
    const model = shown.getModel();

    shown.getContainerDomNode().remove();
    shown.dispose();
    model?.dispose();
    delete document.documentElement.dataset['theme'];
});

describe.each(['light', 'dark'] as const)('the code of the editor in the %s theme', (theme) => {
    it.each(SAMPLES)('paints %s in the colours of GitHub', async (language, text, pieces) => {
        await wear(theme);

        const painted = await paint(text, language);
        const roles = GITHUB[theme].roles;
        const wanted = Object.entries(pieces);

        expect(
            Object.fromEntries(wanted.map(([piece]) => [piece, colorOf(painted, piece)])),
        ).toEqual(Object.fromEntries(wanted.map(([piece, role]) => [piece, roles[role]])));
    });
});

describe.each(WINDOW_THEMES)('the editor of the %s theme', (theme) => {
    /** A token no rule reaches would keep a colour of Monaco in the middle of GitHub's. */
    it('paints no language with a colour of its own theme but the plain text', async () => {
        await wear(theme);

        const [plain] = await paint('a', 'plaintext');
        const allowed = new Set([...Object.values(GITHUB[theme].roles), plain?.[1]]);
        const strays: string[] = [];

        for (const [language, text] of SAMPLES) {
            const painted = await paint(text, language);

            strays.push(
                ...painted
                    .filter(([, color]) => !allowed.has(color))
                    .map(([piece, color]) => `${language} ${piece} #${color}`),
            );
        }

        expect(strays).toEqual([]);
    });

    it('reads every colour of code at AA on the ground of the editor', () => {
        const { brackets, roles } = GITHUB[theme];
        const faint = [...Object.values(roles), ...brackets].filter(
            (color) => contrast(color, GROUND[theme]) < 4.5,
        );

        expect(faint).toEqual([]);
    });

    it('colours nested brackets with the pairs of GitHub, and nothing of the chrome', () => {
        const { colors, inherit } = editorTheme(theme);

        expect(inherit).toBe(true);
        expect(Object.keys(colors)).toEqual(
            [1, 2, 3, 4, 5, 6].map((depth) => `editorBracketHighlight.foreground${String(depth)}`),
        );
        expect(colors['editorBracketHighlight.foreground1']).toBe(
            `#${GITHUB[theme].brackets[0] ?? ''}`,
        );
    });
});

describe('the colours of markdown', () => {
    it('keeps the ones it was given', () => {
        const worn = (theme: WindowTheme) =>
            Object.fromEntries(
                editorTheme(theme)
                    .rules.filter((rule) => rule.token.endsWith('.md'))
                    .map((rule) => [rule.token, rule.foreground]),
            );

        expect(worn('light')).toMatchObject({
            'markup.heading.md': '0550ae',
            'markup.quote.md': '0550ae',
            'markup.list.md': '8a4600',
            'string.other.link.md': '0a3069',
            'constant.character.escape.md': 'b35900',
            'entity.name.tag.md': '0550ae',
        });
        expect(worn('dark')).toMatchObject({
            'markup.heading.md': '79c0ff',
            'markup.quote.md': 'a5d6ff',
            'markup.list.md': 'fdac54',
            'string.other.link.md': 'a5d6ff',
            'constant.character.escape.md': 'ec8e2c',
            'entity.name.tag.md': 'a5d6ff',
        });
        expect(editorTheme('light').rules).toContainEqual({
            fontStyle: 'bold',
            token: 'markup.bold.md',
        });
    });

    it('gives each token one rule', () => {
        const rules: readonly ThemeRule[] = [...CODE_RULES, ...MARKDOWN_RULES];
        const tokens = rules.map(([token]) => token);

        expect(tokens).toHaveLength(new Set(tokens).size);
    });
});
