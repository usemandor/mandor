// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

export { GitError } from './git/git-error.js';
export { type NetworkAccess } from './git/network-access.js';
export { remoteReachable } from './git/remote-reachable.js';

export { abortMerge } from './repo/abort-merge.js';
export { aheadBehind } from './repo/ahead-behind.js';
export { blobText } from './repo/blob-text.js';
export { touchedSince } from './repo/touched-since.js';
export { cloneOrigin, type OriginCopy } from './repo/clone-origin.js';
export { cloneRepo } from './repo/clone-repo.js';
export { OriginForeignError } from './repo/origin-foreign-error.js';
export { commitAll } from './repo/commit-all.js';
export { commitMessage, type RepoChange } from './repo/commit-message.js';
export { commitPaths } from './repo/commit-paths.js';
export { concludeMerge } from './repo/conclude-merge.js';
export { deletedBySide } from './repo/deleted-by-side.js';
export { fastForward } from './repo/fast-forward.js';
export { fetchRemote } from './repo/fetch-remote.js';
export { hasCommits } from './repo/has-commits.js';
export { headCommit } from './repo/head-commit.js';
export { indexAsDisk } from './repo/index-as-disk.js';
export { initRepo } from './repo/init-repo.js';
export { isPrivateEntry } from './repo/private-dir.js';
export { restorePrivate, setPrivateAside, untrackPrivate } from './repo/keep-private.js';
export { lastChange } from './repo/last-change.js';
export { mergeRemote } from './repo/merge-remote.js';
export { mergeTrees, type MergeTrees, type TreeBlobs } from './repo/merge-trees.js';
export { nameFirstBranch } from './repo/name-first-branch.js';
export { pushBranch } from './repo/push-branch.js';
export { recoverRepo } from './repo/recover-repo.js';
export { refusedPaths } from './repo/refused-paths.js';
export { restoreFile } from './repo/restore-file.js';
export { stageFiles } from './repo/stage-files.js';
export { status } from './repo/status.js';
export { unstagedParts } from './repo/unstaged-parts.js';
