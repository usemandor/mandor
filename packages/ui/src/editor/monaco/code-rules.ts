import type { ThemeRule } from './theme-rule.js';

/**
 * What each token of code wears. A token matches the longest rule that starts it, so a name with
 * no suffix speaks for every language and one with a suffix for that language alone.
 */
const EVERY_LANGUAGE: readonly ThemeRule[] = [
    ['annotation', 'entity'],
    ['attribute.name', 'constant'],
    ['attribute.value', 'string'],
    ['attribute.value.number', 'constant'],
    ['attribute.value.unit', 'constant'],
    ['comment', 'comment'],
    ['constant', 'constant'],
    ['delimiter', 'text'],
    ['function', 'entity'],
    ['identifier', 'text'],
    ['keyword', 'keyword'],
    ['keyword.false', 'constant'],
    ['keyword.flow', 'keyword'],
    ['keyword.nil', 'constant'],
    ['keyword.null', 'constant'],
    ['keyword.true', 'constant'],
    ['metatag', 'tag'],
    ['number', 'constant'],
    ['number.hex', 'constant'],
    ['operator', 'keyword'],
    ['regexp', 'tag'],
    ['string', 'string'],
    ['string.escape', 'constant'],
    ['tag', 'tag'],
    ['type', 'constant'],
    ['variable', 'variable'],
    ['variable.parameter', 'variable'],
    ['variable.predefined', 'constant'],
];

/**
 * Where one language says it otherwise. The theme Monaco ships names some of these tokens with
 * their suffix, so a rule of every language would never reach them.
 */
const ONE_LANGUAGE: readonly ThemeRule[] = [
    ['attribute.value.html', 'string'],
    ['attribute.value.xml', 'string'],
    ['delimiter.html', 'text'],
    ['delimiter.xml', 'text'],
    ['keyword.json', 'constant'],
    // GraphQL: its operators are the punctuation of a query, and `$id` is one of its variables.
    ['argument.identifier.gql', 'variable'],
    // The base themes paint every `key` of their own; a field of a query is plain text.
    ['key.identifier.gql', 'text'],
    ['key.ini', 'keyword'],
    ['attribute.value.hex.css', 'constant'],
    ['attribute.value.number.css', 'constant'],
    ['attribute.value.unit.css', 'constant'],
    ['operator.gql', 'text'],
    ['type.identifier.gql', 'constant'],
    ['metatag.content.html', 'constant'],
    ['metatag.html', 'tag'],
    ['metatag.php', 'keyword'],
    ['metatag.xml', 'tag'],
    ['operator.sql', 'keyword'],
    ['operator.swift', 'keyword'],
    ['predefined.sql', 'entity'],
    ['string.html', 'string'],
    ['string.key.json', 'tag'],
    ['string.sql', 'string'],
    ['string.value.json', 'string'],
    ['string.yaml', 'string'],
    // In python `string.escape` is the quote that opens a string, not an escape.
    ['string.escape.python', 'string'],
    ['string.escape.xml', 'constant'],
    // The decorators of python, and the commands a shell knows.
    ['tag.python', 'entity'],
    ['type.identifier.shell', 'entity'],
    // In YAML the grammar calls a key a type.
    ['keyword.yaml', 'constant'],
    ['namespace.yaml', 'variable'],
    ['operators.yaml', 'text'],
    ['type.yaml', 'tag'],
    // A `{{template}}` standing for a value of a payload reads as text.
    ['template.json', 'text'],
];

export const CODE_RULES: readonly ThemeRule[] = [...EVERY_LANGUAGE, ...ONE_LANGUAGE];
