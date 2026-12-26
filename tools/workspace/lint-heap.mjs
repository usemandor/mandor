/**
 * What a typed ESLint is given to grow into. It holds the TypeScript program of everything it
 * lints, and on a small machine the heap Node sizes on its own ends it half way.
 *
 * It goes on the command line of ESLint, never in the `NODE_OPTIONS` of a whole run: V8 puts the
 * flag above the `resourceLimits` of every worker, and a test of a reader told to stay within
 * 32 MB would let it grow to this instead.
 */
export const LINT_HEAP_BYTES = 4 * 1024 ** 3;

/** The flags of Node a run of ESLint starts with. */
export const LINT_NODE_FLAGS = [`--max-old-space-size=${String(LINT_HEAP_BYTES / 1024 ** 2)}`];
