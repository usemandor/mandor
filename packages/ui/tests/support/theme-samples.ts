import type { EditorRole } from '../../src/editor/themes/editor-themes.js';

/** Each language of the editor with a line of it, and what some pieces of the line are. */
export const SAMPLES: readonly [
    language: string,
    text: string,
    pieces: Record<string, EditorRole>,
][] = [
    [
        'jsonc',
        '{"id": "a", "n": 2, "ok": true, "v": {{value}}} // note',
        {
            '"id"': 'key',
            '"a"': 'string',
            '2': 'number',
            true: 'const',
            '{{value}}': 'text',
            '// note': 'comment',
            ',': 'text',
        },
    ],
    [
        'json',
        '{"type": "object", "minimum": 1, "nullable": false}',
        { '"type"': 'key', '"object"': 'string', '1': 'number', false: 'const' },
    ],
    [
        'script',
        "const id = make(true, 'a\\n'); // go",
        {
            const: 'storage',
            id: 'declared',
            make: 'fn',
            true: 'const',
            '\\n': 'escape',
            '// go': 'comment',
        },
    ],
    [
        'script',
        'run((order) => { if (order) { return mandor.response.status !== null; } });',
        {
            '=>': 'storage',
            if: 'keyword',
            return: 'keyword',
            mandor: 'var',
            response: 'var',
            '.': 'text',
            status: 'var',
            '!==': 'op',
            null: 'const',
        },
    ],
    [
        'javascript',
        "await fetch('https://a.dev', { method: 'POST' });",
        { await: 'keyword', fetch: 'fn', "'https://a.dev'": 'string', method: 'var' },
    ],
    [
        'typescript',
        'const id: Total = 2;',
        { const: 'word', id: 'var', Total: 'type', '2': 'number' },
    ],
    [
        'graphql',
        'query($id: ID!) { user(id: $id, n: 2) { name } }',
        { query: 'word', $id: 'variable', user: 'var', '2': 'number', ':': 'text' },
    ],
    [
        'xml',
        '<?xml v="1"?><a b="c">d &amp; e</a><!-- n -->',
        { xml: 'tag', a: 'tag', b: 'attribute', '"c"': 'string', '&amp;': 'const' },
    ],
    [
        'html',
        '<!DOCTYPE html><p class="x">y</p><!-- n -->',
        { p: 'tag', class: 'attribute', '"x"': 'string' },
    ],
    [
        'yaml',
        'name: "a"\ncount: 2\nok: true\nplain: text # n',
        { name: 'key', '"a"': 'string', '2': 'number', true: 'const', text: 'string' },
    ],
    ['binary', '00000000: 7B 0A  {.', { '00000000:': 'comment', '7B': 'number', '{.': 'string' }],
    [
        'shell',
        "curl -X POST 'https://a.dev' $TOKEN # n",
        { curl: 'fn', '-X': 'attribute', "'https://a.dev'": 'string', $TOKEN: 'variable' },
    ],
    ['bat', 'set A="b" %TOKEN%', { set: 'word', '%TOKEN%': 'variable' }],
    [
        'powershell',
        '$body = "a"; if ($true) { 2 }',
        { $body: 'variable', '"a"': 'string', if: 'word', '2': 'number' },
    ],
    [
        'python',
        "@cache\ndef f():\n    return requests.post('a', timeout=2) # n",
        { '@cache': 'fn', def: 'word', "'": 'string', '2': 'number', '# n': 'comment' },
    ],
    [
        'go',
        'func f() { if ok := true; ok { return "a", 2, nil } }',
        { func: 'word', true: 'const', nil: 'const', '"a"': 'string', '2': 'number' },
    ],
    [
        'java',
        '@Override public boolean f() { return true; } // n',
        { '@Override': 'fn', public: 'word', true: 'const', '// n': 'comment' },
    ],
    [
        'csharp',
        'var a = new HttpClient("b", null, 2);',
        { var: 'word', null: 'const', '2': 'number' },
    ],
    [
        'php',
        "<?php $ch = curl_init('a'); // n",
        { '<?php': 'word', $ch: 'variable', "'a'": 'string' },
    ],
    [
        'sql',
        "select count(*) from t where a = 'b' and c > 2",
        { select: 'word', count: 'fn', "'b'": 'string', '2': 'number' },
    ],
    ['css', 'a.b { margin: 2px #fff }', { '2px': 'const' }],
    ['swift', 'let a = 2 + 1 // n', { let: 'word', '2': 'number', '+': 'word' }],
    ['ruby', 'def f; "a"; end # n', { def: 'word' }],
    ['rust', 'fn main() { let a = 2; }', { fn: 'word', '2': 'number' }],
    ['kotlin', 'fun f() { val a = "b" }', { fun: 'word' }],
    ['dockerfile', 'FROM node:26 # n', { FROM: 'word' }],
    ['ini', '[a]\nb=c ; n', { b: 'keyword' }],
];
