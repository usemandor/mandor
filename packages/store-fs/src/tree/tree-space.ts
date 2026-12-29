/**
 * One file of a tree as it is listed. Its `path` says where it sits —folder ids and the name of
 * the file— and its `name` is what it is known by wherever it sits.
 */
export type TreeLeaf = {
    kind: string;
    path: string;
    name: string;
    title: string;
    duplicate?: true | undefined;
};

export type TreeFolderNode<Leaf> = {
    kind: 'folder';
    path: string;
    title: string;
    children: TreeNode<Leaf>[];
};

export type TreeNode<Leaf> = Leaf | TreeFolderNode<Leaf>;

/**
 * What a workspace files by name in folders a person arranges: its docs and its models. Each
 * level keeps its order in a file, and a file is told by its name wherever it sits.
 */
export type TreeKind<Leaf extends TreeLeaf = TreeLeaf> = {
    /** The directory of the workspace that holds them. */
    dir: string;
    /** The file that keeps the order of the top level; a folder keeps its own in `folder.yaml`. */
    orderFile: string;
    /** Whether a file of one of its directories is one of them. */
    isFile: (fileName: string) => boolean;
    /** Throws unless the name is one of its files: it runs before every `join`. */
    assertFile: (fileName: string) => void;
    /** What two files share to be one and the same. */
    claimed: (leaf: Pick<TreeLeaf, 'kind' | 'name'>) => string;
    /** One file of a level as the tree shows it. */
    leaf: (file: string, path: string, fileName: string) => Leaf | Promise<Leaf>;
};

/** The tree of one kind in one workspace. */
export type TreeSpace<Leaf extends TreeLeaf = TreeLeaf> = {
    kind: TreeKind<Leaf>;
    root: string;
    workspaceId: string;
};
