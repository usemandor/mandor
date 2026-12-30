import type { languages } from 'monaco-editor/editor/editor.api.js';

/** Words that name a value of the language rather than do something. */
const CONSTANTS = ['false', 'null', 'super', 'this', 'true', 'undefined'];

/** Words that steer the flow of a script, told apart from the words that declare. */
const CONTROL = [
    'await',
    'break',
    'case',
    'catch',
    'continue',
    'default',
    'do',
    'else',
    'export',
    'finally',
    'for',
    'from',
    'if',
    'import',
    'of',
    'return',
    'switch',
    'throw',
    'try',
    'while',
    'with',
    'yield',
];

/** How a word of the language reads: a value it names, a turn of its flow or any other. */
const WORDS = {
    '@constants': 'constant.language',
    '@control': 'keyword.flow',
    '@keywords': 'keyword',
};

/** Words that are only a keyword in front of what they act on: `{ from: 1 }` is a name. */
const CONTEXTUAL =
    /(?:async|constructor|from|get|of|set|static|symbol)(?=\s*(?:[:,;)=}\].+<>&|?%-]|!=|$)|\[)/;

/**
 * What the grammar of JavaScript that Monaco ships calls an identifier and nothing more: a call, a
 * property, a constant being declared. Told apart, a script reads as it does on GitHub.
 */
const NAMES: languages.IMonarchLanguageRule[] = [
    [/\.{3}/, 'operator'],
    [/(\?\.|\.)(\s*)(#?[A-Za-z_$][\w$]*)(?=\s*\()/, ['delimiter', '', 'function']],
    [/(\?\.|\.)(\s*)(#?[A-Za-z_$][\w$]*)/, ['delimiter', '', 'identifier']],
    [/(const)(\s+)([A-Za-z_$][\w$]*)/, ['keyword', '', 'constant']],
    // Right against its arguments it is the name of a call: a keyword is spaced apart from them.
    [/(?:from|get|of|set)(?=\()/, 'function'],
    [CONTEXTUAL, 'identifier'],
    [/#?[A-Za-z_$][\w$]*(?=\s*\()/, { cases: { ...WORDS, '@default': 'function' } }],
    [/#?[a-z_$][\w$]*/, { cases: { ...WORDS, '@default': 'identifier' } }],
    [/[A-Z][\w$]*/, 'constant'],
    // The arrow of a function declares it, as `function` does.
    [/=>/, 'keyword'],
    [/[=!]==?|&&|\|\||\?\?=?|[+\-*%<>&|^~]=?|[=!?]/, 'operator'],
];

/** The grammar of a script: the one of JavaScript, with its names told apart. */
export function scriptGrammar(javascript: languages.IMonarchLanguage): languages.IMonarchLanguage {
    const { common = [], string_backtick: template = [], ...states } = javascript.tokenizer;

    return {
        ...javascript,
        constants: CONSTANTS,
        control: CONTROL,
        tokenizer: {
            ...states,
            common: [...NAMES, ...common],
            // A `$` that opens nothing is text of the template: the grammar has no rule for it.
            string_backtick: [[/\$(?!\{)/, 'string'], ...template],
        },
    };
}
