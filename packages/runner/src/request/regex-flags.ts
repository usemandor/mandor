/**
 * The flags that give V8 its linear regex engine. A pattern with a quantifier inside a quantifier
 * backtracks exponentially, and the schemas that check every frame, payload and answer come with
 * documents someone else wrote. Past a number of backtracks V8 reads the regex again with its
 * linear engine, which answers the same in time proportional to the text. It takes no pattern read
 * with `u`; `@mandor/validate` drops that flag where the pattern does not need it. The engine on its
 * own is what lets `@mandor/validate` ask whether it reads a pattern, and leave out the risky ones
 * it does not.
 */
export const REGEX_FLAGS =
    '--enable-experimental-regexp-engine --enable-experimental-regexp-engine-on-excessive-backtracks';
