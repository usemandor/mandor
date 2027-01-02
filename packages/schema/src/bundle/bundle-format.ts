/**
 * The format of a workspace bundle: the one this build writes and the newest it reads. A reader
 * names a newer one it cannot read, instead of reading part of it.
 */
export const BUNDLE_FORMAT = 1;

/**
 * The revision of the contract of the workspace file, as it is published: a semantic version of
 * its own, apart from the format the file declares and from the version of each app. A patch
 * changes descriptions and examples, a minor adds optional keys or a kind of item, and a major
 * is a new `BUNDLE_FORMAT`: a reader of the one before can no longer read the file.
 */
export const WORKSPACE_CONTRACT_REVISION = '1.5.0';

/**
 * The revisions of the contract that are published, oldest first. Its files sit at the address of
 * its schema and never change again: a test compares them with the sums written when it went out.
 * A revision enters this list once its folder is complete, with its `CHANGELOG.md` and `LICENSE`.
 * The folder of a revision not listed yet is still being written, and the site does not serve it.
 */
export const PUBLISHED_CONTRACT_REVISIONS: readonly string[] = [
    '1.0.0',
    '1.1.0',
    '1.1.1',
    '1.2.0',
    '1.3.0',
    '1.4.0',
];

/** Where the schema of this revision is published, and what the schema calls itself. */
export const WORKSPACE_SCHEMA_ID = `https://usemandor.com/schemas/workspace/${WORKSPACE_CONTRACT_REVISION}/workspace.schema.json`;
