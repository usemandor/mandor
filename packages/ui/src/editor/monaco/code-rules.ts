import type { ThemeRule } from './theme-rule.js';

/**
 * What each token of code wears. A token matches the longest rule that starts it, so a name with
 * no suffix speaks for every language and one with a suffix for that language alone.
 */
const EVERY_LANGUAGE: readonly ThemeRule[] = [
    ['annotation', 'fn'],
    ['attribute.name', 'attribute'],
    ['attribute.value', 'string'],
    ['attribute.value.number', 'number'],
    ['attribute.value.unit', 'number'],
    ['comment', 'comment'],
    ['constant', 'const'],
    ['delimiter', 'text'],
    ['function', 'fn'],
    ['identifier', 'text'],
    ['keyword', 'word'],
    ['keyword.false', 'const'],
    ['keyword.flow', 'keyword'],
    ['keyword.nil', 'const'],
    ['keyword.null', 'const'],
    ['keyword.true', 'const'],
    ['metatag', 'tag'],
    ['number', 'number'],
    ['number.hex', 'number'],
    ['operator', 'op'],
    ['regexp', 'regexp'],
    ['string', 'string'],
    ['string.escape', 'escape'],
    ['tag', 'tag'],
    ['type', 'type'],
    ['variable', 'variable'],
    ['variable.parameter', 'variable'],
    ['variable.predefined', 'const'],
];

/**
 * Where one language says it otherwise. The theme Monaco ships names some of these tokens with
 * their suffix, so a rule of every language would never reach them.
 */
const ONE_LANGUAGE: readonly ThemeRule[] = [
    // JavaScript and TypeScript tell a declared constant and a name from the rest, and `const`
    // and `=>` from the words that steer the flow.
    ['constant.js', 'declared'],
    ['constant.language', 'const'],
    ['identifier.js', 'var'],
    ['identifier.ts', 'var'],
    ['keyword.js', 'storage'],
    ['attribute.value.html', 'string'],
    ['attribute.value.xml', 'string'],
    ['delimiter.html', 'text'],
    ['delimiter.xml', 'text'],
    ['keyword.json', 'const'],
    // GraphQL: its operators are the punctuation of a query, and `$id` is one of its variables.
    ['argument.identifier.gql', 'variable'],
    // The base themes paint every `key` of their own; a field of a query is a property.
    ['key.identifier.gql', 'var'],
    ['key.ini', 'keyword'],
    ['attribute.value.hex.css', 'const'],
    ['attribute.value.number.css', 'const'],
    ['attribute.value.unit.css', 'const'],
    ['operator.gql', 'text'],
    ['type.identifier.gql', 'type'],
    ['metatag.content.html', 'const'],
    ['metatag.html', 'tag'],
    ['metatag.php', 'word'],
    ['metatag.xml', 'tag'],
    ['operator.sql', 'word'],
    ['operator.swift', 'word'],
    ['predefined.sql', 'fn'],
    ['string.html', 'string'],
    ['string.key.json', 'key'],
    ['string.sql', 'string'],
    ['string.value.json', 'string'],
    ['string.yaml', 'string'],
    // In python `string.escape` is the quote that opens a string, not an escape.
    ['string.escape.python', 'string'],
    ['string.escape.xml', 'const'],
    // The decorators of python, and the commands a shell knows.
    ['tag.python', 'fn'],
    ['type.identifier.shell', 'fn'],
    // In YAML the grammar calls a key a type.
    ['keyword.yaml', 'const'],
    ['namespace.yaml', 'variable'],
    ['operators.yaml', 'text'],
    ['type.yaml', 'key'],
    // A `{{template}}` standing for a value of a payload reads as text.
    ['template.json', 'text'],
];

export const CODE_RULES: readonly ThemeRule[] = [...EVERY_LANGUAGE, ...ONE_LANGUAGE];
