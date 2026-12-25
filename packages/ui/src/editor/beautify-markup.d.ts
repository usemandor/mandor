/** The options of the markup layout this app sets, and no other: js-beautify ships no types. */
type MarkupLayout = {
    end_with_newline?: boolean;
    extra_liners?: string[];
    indent_inner_html?: boolean;
    indent_size?: number;
    indent_with_tabs?: boolean;
    max_preserve_newlines?: number;
    preserve_newlines?: boolean;
    wrap_line_length?: number;
};

/** The HTML laid out by the rules of a browser. */
export function beautifyMarkup(source: string, options?: MarkupLayout): string;
