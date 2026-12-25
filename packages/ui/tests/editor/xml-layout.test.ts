import { describe, expect, it } from 'vitest';

import { xmlLayout } from '../../src/editor/xml-layout.js';

const UNIT = '  ';

/** The layout of a text whose root holds one element, which must come out as written. */
function kept(element: string): void {
    expect(xmlLayout(`<a>${element}</a>`, UNIT)).toBe(`<a>\n${UNIT}${element}\n</a>`);
}

describe('laying out xml', () => {
    it('keeps the run of spaces and the edges of a value', () => {
        kept('<nombre>Ana   Paz</nombre>');
        kept('<clave>  abc  </clave>');
        kept('<vacio>   </vacio>');
        kept('<t>{{base}}   {{x}}</t>');
    });

    it('never indents the lines of a text, nor drops its blank ones', () => {
        kept('<t>uno\n\n\n   dos</t>');
        kept('<k><![CDATA[ x   y\n  <z>  ]]></k>');
    });

    it('leaves an element that mixes text and tags as it came', () => {
        kept('<p>hola <b>mundo</b>, fin</p>');
        kept('<t>\n  {{#if}} <b><c/></b>\n</t>');
    });

    it('moves nothing under xml:space preserve', () => {
        kept('<t xml:space="preserve">  <b/>   <c/>  </t>');
        kept("<t xml:space='preserve'><b> </b></t>");
    });

    it('steps in the space between tags and nothing else', () => {
        const source =
            '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY e "x>]">]><a v="uno   dos" w="x>y">\n\n  <!-- n   >\n  --><?pi  d ?><b><c/></b></a>';

        expect(xmlLayout(source, UNIT)).toBe(
            [
                '<?xml version="1.0"?>',
                '<!DOCTYPE a [<!ENTITY e "x>]">]>',
                '<a v="uno   dos" w="x>y">',
                '  <!-- n   >\n  -->',
                '  <?pi  d ?>',
                '  <b>',
                '    <c/>',
                '  </b>',
                '</a>',
            ].join('\n'),
        );
    });

    it('reads an instruction inside the document type, quotes and all', () => {
        const doctype = "<!DOCTYPE a [<?x don't do ?> <!ELEMENT a ANY>]>";

        expect(xmlLayout(`${doctype}<a><b/></a>`, UNIT)).toBe(`${doctype}\n<a>\n  <b/>\n</a>`);
    });

    it('leaves a text with a stretch it cannot read as it came', () => {
        const unread = '<a><b/></a> <';

        expect(xmlLayout(unread, UNIT)).toBe(unread);
    });

    /** A rule that can split a run two ways would try every split before giving up. */
    it('gives up at once on a document type that never closes', () => {
        const open = `<!DOCTYPE a [ ' ${'palabra '.repeat(500)}`;

        expect(xmlLayout(open, UNIT)).toBe(open);
    });

    it.each(['<!--a-->', '<?a?>'])('gives up at once after a run of %s inside it', (piece) => {
        const open = `<!DOCTYPE a [${piece.repeat(500)}"><a><b/></a>`;

        expect(xmlLayout(open, UNIT)).toBe(open);
    });

    it('leaves a text nested past its ceiling as it came', () => {
        const deep = '<a>'.repeat(3000) + '</a>'.repeat(3000);

        expect(xmlLayout(deep, UNIT)).toBe(deep);
    });

    it('lays out its own answer the same way', () => {
        const once = xmlLayout('<a><b><c>1  2</c></b></a>', '\t');

        expect(once).toBe('<a>\n\t<b>\n\t\t<c>1  2</c>\n\t</b>\n</a>');
        expect(xmlLayout(once, '\t')).toBe(once);
    });
});
