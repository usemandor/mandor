import type { ThemeRule } from './theme-rule.js';

/**
 * Each markdown scope a theme colours, spelt as the token the markdown grammar emits. The
 * code of a fenced block goes on in the tokens of its own language.
 */
export const MARKDOWN_RULES: readonly ThemeRule[] = [
    ['markup.heading.md', 'heading', 'bold'],
    ['meta.separator.md', 'heading', 'bold'],
    ['markup.quote.md', 'quote'],
    ['markup.list.md', 'list'],
    ['markup.bold.md', null, 'bold'],
    ['markup.italic.md', null, 'italic'],
    ['markup.strikethrough.md', null, 'strikethrough'],
    ['markup.inline.raw.md', 'raw'],
    ['markup.underline.link.md', null, 'underline'],
    ['string.other.link.md', 'link'],
    ['constant.other.reference.link.md', 'link'],
    ['constant.character.escape.md', 'escape'],
    ['entity.name.tag.md', 'tag'],
    ['comment.md', 'comment'],
];
