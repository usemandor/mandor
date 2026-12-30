import type { PathNode } from '../tree/tree-paths.js';

/** A node of a tree of folders and named leaves, as a section of the lateral draws it. */
export type FiledNode<N> = PathNode<N> & { kind: string; title: string };
