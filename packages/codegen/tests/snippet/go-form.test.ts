import { describe, expect, it } from 'vitest';

import { goCommandOf } from '../../src/snippet/go-command.js';
import { formImports, partLines } from '../../src/snippet/go-form.js';
import { TYPED_FORM } from './typed-form.js';

const fields = TYPED_FORM.body.type === 'form' ? TYPED_FORM.body.fields : [];

describe('the parts of a Go form', () => {
    it('opens a part that names its type whole, its header aligned as gofmt does', () => {
        const code = goCommandOf(TYPED_FORM, {
            timeoutSeconds: undefined,
            insecureSkipVerify: false,
        });

        expect(code).toContain('writer.CreatePart(textproto.MIMEHeader{');
        expect(code).toContain('"Content-Type":        {"application/json"}');
        expect(code).toContain('"Content-Type":        {"image/x-me"}');
        expect(code).toContain('"net/textproto"');
        expect(partLines(fields).join('\n')).toContain('filename=\\"me.png\\"');
    });

    it('leaves the writer to type the parts that name nothing', () => {
        const plain = fields.map(({ name, value, kind }) => ({ name, value, kind }));

        expect(partLines(plain).join('\n')).toContain('writer.WriteField("data", "{}")');
        expect(partLines(plain).join('\n')).toContain('writer.CreateFormFile("pic", "me.png")');
        expect(formImports(plain)).toEqual(['bytes', 'mime/multipart', 'os']);
    });
});
