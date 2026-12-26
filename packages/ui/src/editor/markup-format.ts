import { codePreferences } from './code-preferences.js';
import { xmlDiagnostics } from './xml-diagnostics.js';
import { xmlLayout } from './xml-layout.js';

/** The markup the layout knows: HTML by the rules of a browser, XML by its own. */
type Markup = 'html' | 'xml';

/** One level per nesting, no wrapping and no blank lines of the formatter's own. */
const HTML_LAYOUT = {
    end_with_newline: false,
    extra_liners: [],
    indent_inner_html: true,
    max_preserve_newlines: 1,
    preserve_newlines: true,
    wrap_line_length: 0,
};

type Layout = (text: string) => Promise<string | null>;

async function formattedHtml(text: string): Promise<string> {
    const { beautifyMarkup } = await import('./beautify-markup.js');

    // A level steps in as the editors type it.
    const { indentSize, indentWithTabs } = codePreferences();

    return beautifyMarkup(text, {
        ...HTML_LAYOUT,
        indent_size: indentSize,
        indent_with_tabs: indentWithTabs,
    });
}

/** XML that does not parse is left alone, as JSON is. */
function formattedXml(text: string): Promise<string | null> {
    const { indentSize, indentWithTabs } = codePreferences();
    const unit = indentWithTabs ? '\t' : ' '.repeat(indentSize);

    return Promise.resolve(xmlDiagnostics(text).length > 0 ? null : xmlLayout(text, unit));
}

const LAYOUT_OF_MARKUP: Record<Markup, Layout> = { html: formattedHtml, xml: formattedXml };

/**
 * The markup laid out level by level. The HTML formatter loads the first time something is
 * formatted, not when the editor opens. HTML is never broken, the way a browser reads it.
 */
export function formattedMarkup(text: string, markup: Markup): Promise<string | null> {
    return LAYOUT_OF_MARKUP[markup](text);
}
