import { describe, expect, it } from 'vitest';

import { CurlParseError } from '../../src/curl/curl-parse-error.js';
import { formBody } from '../../src/curl/curl-form.js';
import type { FormPart } from '../../src/curl/curl-body-part.js';

function form(value: string, kind: FormPart['kind'] = 'form'): FormPart {
    return {
        flag: '-F',
        kind,
        value,
    };
}

describe('the fields of a curl form', () => {
    it('reads a text field up to the first equals sign', () => {
        expect(formBody([form('name=ana=1')])).toEqual({
            body: {
                type: 'form',
                fields: [{ key: 'name', value: 'ana=1', enabled: true, kind: 'text' }],
            },
            notices: [],
            files: [],
        });
    });

    it('cuts the value at the first modifier', () => {
        const fields = (value: string) => {
            const { body } = formBody([form(value)]);

            return body.type === 'form' ? body.fields.map((field) => field.value) : [];
        };

        expect(fields('a=b;type=text/plain')).toEqual(['b']);
        expect(fields('a=b;filename=x')).toEqual(['b']);
        expect(fields('a=b;headers=X: y')).toEqual(['b']);
        expect(fields('a=b;encoder=base64')).toEqual(['b']);
        expect(fields('a=b;c')).toEqual(['b;c']);
    });

    it('keeps a file as a field with no file, and names the one the command had', () => {
        const unchosen = (key: string) => ({ key, value: '', enabled: true, kind: 'file' });

        expect(formBody([form('doc=@docs/a.pdf;type=application/pdf'), form('d2=@/x/b')])).toEqual({
            body: {
                type: 'form',
                fields: [{ ...unchosen('doc'), contentType: 'application/pdf' }, unchosen('d2')],
            },
            notices: [
                { code: 'formFileCopy', subject: 'a.pdf' },
                { code: 'formFileCopy', subject: 'b' },
            ],
            files: [
                { field: 'doc', path: 'docs/a.pdf', as: 'bytes' },
                { field: 'd2', path: '/x/b', as: 'bytes' },
            ],
        });
    });

    it('leaves out a field that reads its text from a file', () => {
        expect(formBody([form('note=<note.txt')])).toEqual({
            body: { type: 'form', fields: [] },
            notices: [{ code: 'formFileContent', subject: 'note' }],
            files: [{ field: 'note', path: 'note.txt', as: 'text' }],
        });
    });

    it('takes --form-string as text without looking at @, < or ;', () => {
        const { body, notices } = formBody([form('a=@x;type=y', 'form-string')]);

        expect(notices).toEqual([]);
        expect(body).toEqual({
            type: 'form',
            fields: [{ key: 'a', value: '@x;type=y', enabled: true, kind: 'text' }],
        });
    });

    it('refuses a field with no equals sign', () => {
        expect(() => formBody([form('nope')])).toThrow(
            expect.objectContaining({ reason: 'syntax', subject: '--form' }),
        );
        expect(() => formBody([form('nope', 'form-string')])).toThrow(CurlParseError);
        expect(() => formBody([form('nope', 'form-string')])).toThrow(
            expect.objectContaining({ subject: '--form-string' }),
        );
    });
});

describe('a file path that -F takes between double quotes', () => {
    it('is read to its closing quote, with its escapes undone and its modifiers left out', () => {
        const namedBy = (value: string) =>
            formBody([form(value)]).notices.map((notice) => notice.subject);

        expect(namedBy('a=@"d/x;y.txt";type=text/plain')).toEqual(['x;y.txt']);
        expect(namedBy(String.raw`a=@"d/say \"hi\".txt"`)).toEqual(['say "hi".txt']);
    });
});

describe('a text that -F takes between double quotes', () => {
    const valuesOf = (value: string) => {
        const { body } = formBody([form(value)]);

        return body.type === 'form' ? body.fields.map((field) => field.value) : [];
    };

    it.each([
        ['keeps what curl keeps, without them', 'a="con; punto"', 'con; punto'],
        ['reads an escaped quote and backslash', String.raw`a="q \" \\ \n"`, String.raw`q " \ \n`],
        ['leaves out what follows the closing one', 'a="x" junk', 'x'],
        ['takes no modifier into the value', 'a="x" ;type=text/plain', 'x'],
        ['is text even where it starts with an at sign', 'a="@d.txt"', '@d.txt'],
        ['is a letter of the value when it never closes', 'a="open', '"open'],
    ])('%s', (_name, part, value) => {
        expect(valuesOf(part)).toEqual([value]);
    });
});

// The request holds no file name, headers or encoding per field: each one is named.
describe('what -F says of a part and a field cannot hold', () => {
    const lossesOf = (value: string) => formBody([form(value)]).notices;
    const valuesOf = (value: string) => {
        const { body } = formBody([form(value)]);

        return body.type === 'form' ? body.fields.map((field) => field.value) : [];
    };

    it.each([
        ['its file name', 'a=1;filename=z.txt', 'formPartName'],
        ['its headers', 'a=1;headers="X-P: 1"', 'formPartHeaders'],
        ['its encoding', 'a=1;encoder=base64', 'formPartEncoder'],
    ])('names a field that loses %s', (_name, part, code) => {
        expect(lossesOf(part)).toEqual([{ code, subject: 'a' }]);
    });

    it('leaves the modifier out of the value, however it is spelled', () => {
        expect(valuesOf('a=1; TYPE=text/plain')).toEqual(['1']);
    });

    it('names each loss of a file, after the copy it asks for', () => {
        expect(lossesOf('f=@d.txt;type=application/json;filename=o.json')).toEqual([
            { code: 'formFileCopy', subject: 'd.txt' },
            { code: 'formPartName', subject: 'f' },
        ]);
    });

    it('does not take what a quoted file name holds for another modifier', () => {
        expect(lossesOf('a=1;filename="x;type=y"')).toEqual([
            { code: 'formPartName', subject: 'a' },
        ]);
    });
});

describe('the type= of a part', () => {
    const typesOf = (value: string) => {
        const { body, notices } = formBody([form(value)]);
        const fields = body.type === 'form' ? body.fields : [];

        return { types: fields.map((field) => field.contentType), notices };
    };

    it.each([
        ['is kept on a text', 'a={"x":1};type=application/json', 'application/json'],
        ['is read behind a space, in any case', 'a=1; TYPE=text/plain', 'text/plain'],
        ['is read behind a quoted value', 'a="x" ;type=text/plain', 'text/plain'],
        [
            'keeps its parameters, as curl sends them',
            'a=1;type=a/b; charset=utf-8',
            'a/b; charset=utf-8',
        ],
        ['ends where the next modifier starts', 'a=1;type=a/b;encoder=base64', 'a/b'],
        ['takes {{var}} as written', 'a=1;type={{kind}}', '{{kind}}'],
    ])('%s', (_name, part, type) => {
        expect(typesOf(part).types).toEqual([type]);
    });

    it('is no type when it says nothing, or when it sits inside a quoted name', () => {
        expect(typesOf('a=1;type=').types).toEqual([undefined]);
        expect(typesOf('a=1;filename="x;type=y"').types).toEqual([undefined]);
    });
});
