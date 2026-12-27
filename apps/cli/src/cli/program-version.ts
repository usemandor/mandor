/**
 * What `--version` says: the release, which the workflow writes in the manifest before the build.
 * A build of a checkout declares none, so it says when it was built: two of them can be told apart.
 */
export function programVersion(declared: string, builtAt: string | undefined): string {
    return declared === '0.0.0' && builtAt !== undefined ? `0.0.0-dev.${builtAt}` : declared;
}
