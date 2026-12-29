import type { ThemeRule } from './theme-rule.js';

/**
 * Each markdown scope of the GitHub theme, spelt as the token the markdown grammar emits. The
 * code of a fenced block goes on in the tokens of its own language.
 */
export const MARKDOWN_RULES: readonly ThemeRule[] = [
    ['markup.heading.md', 'constant', 'bold'],
    ['meta.separator.md', 'constant', 'bold'],
    ['markup.quote.md', 'quote'],
    ['markup.list.md', 'list'],
    ['markup.bold.md', null, 'bold'],
    ['markup.italic.md', null, 'italic'],
    ['markup.strikethrough.md', null, 'strikethrough'],
    ['markup.inline.raw.md', 'constant'],
    ['markup.underline.link.md', null, 'underline'],
    ['string.other.link.md', 'string'],
    ['constant.other.reference.link.md', 'string'],
    ['constant.character.escape.md', 'escape'],
    ['entity.name.tag.md', 'quote'],
    ['comment.md', 'comment'],
];
