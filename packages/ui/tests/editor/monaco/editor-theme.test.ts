import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CODE_RULES } from '../../../src/editor/monaco/code-rules.js';
import { constructionOptions } from '../../../src/editor/monaco/construction-options.js';
import { editorTheme } from '../../../src/editor/monaco/editor-theme.js';
import { MARKDOWN_RULES } from '../../../src/editor/monaco/markdown-rules.js';
import '../../../src/editor/monaco/monaco-setup.js';
import type { ThemeRule } from '../../../src/editor/monaco/theme-rule.js';
import {
    DEFAULT_EDITOR_THEMES,
    setEditorThemes,
} from '../../../src/editor/themes/editor-theme-choice.js';
import {
    EDITOR_ROLES,
    editorThemeOf,
    type EditorPalette,
    type EditorRole,
} from '../../../src/editor/themes/editor-themes.js';
import { WINDOW_THEMES } from '../../../src/editor/window-theme.js';
import { colorOf, paintedCode } from '../../support/painted-code.js';
import { SAMPLES } from '../../support/theme-samples.js';

function probeColor(prefix: string, at: number): string {
    return `#${prefix}${at.toString(16).padStart(2, '0')}`;
}

/** A colour of its own for every role, so a token cannot pass wearing the role of another. */
const PROBE: EditorPalette = {
    ...(Object.fromEntries(
        EDITOR_ROLES.map((role, at) => [role, probeColor('aa00', at)]),
    ) as Record<EditorRole, string>),
    brackets: Array.from({ length: 6 }, (_, depth) => probeColor('00bb', depth)),
};

let shown: editor.IStandaloneCodeEditor;

function hex(color: string): string {
    return color.replace('#', '');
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

function wearProbe(theme: (typeof WINDOW_THEMES)[number]): void {
    editor.defineTheme('mandor-probe', editorTheme(theme, PROBE));
    editor.setTheme('mandor-probe');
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
    setEditorThemes(DEFAULT_EDITOR_THEMES);
    delete document.documentElement.dataset['theme'];
    editor.setTheme('mandor-light');
});

describe.each(['light', 'dark'] as const)('the code of the editor in the %s theme', (theme) => {
    it.each(SAMPLES)('paints %s by the roles of its theme', async (language, text, pieces) => {
        wearProbe(theme);

        const painted = await paint(text, language);
        const wanted = Object.entries(pieces);

        expect(
            Object.fromEntries(wanted.map(([piece]) => [piece, colorOf(painted, piece)])),
        ).toEqual(Object.fromEntries(wanted.map(([piece, role]) => [piece, hex(PROBE[role])])));
    });
});

describe.each(WINDOW_THEMES)('the editor of the %s theme', (theme) => {
    /** A token no rule reaches would keep a colour of Monaco in the middle of the theme's. */
    it('paints no language with a colour of its own theme', async () => {
        const allowed = new Set(EDITOR_ROLES.map((role) => hex(PROBE[role])));
        const strays: string[] = [];

        wearProbe(theme);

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

    it('takes the letters and the brackets of the theme, and nothing of the chrome', () => {
        const { colors, inherit } = editorTheme(theme, PROBE);

        expect(inherit).toBe(true);
        expect(colors).toEqual({
            ...Object.fromEntries(
                PROBE.brackets.map((color, depth) => [
                    `editorBracketHighlight.foreground${String(depth + 1)}`,
                    color,
                ]),
            ),
            'editor.foreground': PROBE.text,
        });
    });
});

describe('the theme chosen for the editors', () => {
    it('reaches the editors already open', async () => {
        const github = editorThemeOf('light', 'github-light-default');

        document.documentElement.dataset['theme'] = 'light';
        setEditorThemes({ ...DEFAULT_EDITOR_THEMES, light: github.id });

        await vi.waitFor(async () => {
            expect(colorOf(await paint('def f', 'ruby'), 'def')).toBe(hex(github.word));
        });

        setEditorThemes(DEFAULT_EDITOR_THEMES);

        expect(colorOf(await paint('def f', 'ruby'), 'def')).toBe('0000ff');
    });
});

describe('the rules of the tokens', () => {
    it('gives each token one rule', () => {
        const rules: readonly ThemeRule[] = [...CODE_RULES, ...MARKDOWN_RULES];
        const tokens = rules.map(([token]) => token);

        expect(tokens).toHaveLength(new Set(tokens).size);
    });

    it('colours markdown by its own roles and keeps the type style', () => {
        const rules = editorTheme('light', PROBE).rules;

        expect(rules).toContainEqual({
            fontStyle: 'bold',
            foreground: PROBE.heading,
            token: 'markup.heading.md',
        });
        expect(rules).toContainEqual({ foreground: PROBE.quote, token: 'markup.quote.md' });
        expect(rules).toContainEqual({ foreground: PROBE.link, token: 'string.other.link.md' });
        expect(rules).toContainEqual({ fontStyle: 'bold', token: 'markup.bold.md' });
    });
});
