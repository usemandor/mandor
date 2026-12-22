import { describe, expect, it } from 'vitest';

import { closedMarkdown } from '../../src/markdown/closed-markdown.js';
import { markdownTreeOf } from '../../src/markdown/markdown-tree.js';

describe('a text another follows', () => {
    it.each([
        ['```sh\nnpm i', '```'],
        ['~~~~\n~~~\nuno', '~~~~'],
        ['Uno\n\n   ```\n   dos', '```'],
        ['<!-- borrador\n\ndos', '-->'],
        ['<pre>\nuno\n\ndos', '</pre>'],
        ['<STYLE type="a">\nuno', '</STYLE>'],
        ['<?php uno', '?>'],
        ['<![CDATA[ uno', ']]>'],
        ['<!DOCTYPE html', '>'],
    ])('has its last block ended: %j', (text, ending) => {
        const closed = closedMarkdown(text);

        expect(closed).toBe(`${text}\n${ending}`);
        expect(markdownTreeOf(`${closed}\n\n# Otro`).children.at(-1)).toMatchObject({
            type: 'heading',
        });
    });

    it.each([
        [''],
        ['Uno'],
        ['```\nuno\n```'],
        ['<!-- uno -->'],
        ['<div>\nuno'],
        ['> ```\n> uno'],
        ['- ```\n  uno'],
        ['Uno <!-- dos'],
    ])('stays as it is written when it leaves nothing open: %j', (text) => {
        expect(closedMarkdown(text)).toBe(text);
    });
});
