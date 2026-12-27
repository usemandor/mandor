/** What `mandor init --help` prints. */
export const INIT_USAGE = `Usage: mandor init [folder] --app <request|realtime> [options]

Starts an empty repo of Mandor in a folder (default: this one): a mandor.yaml, and .mandor/,
where secrets live, out of git. A folder that already holds a repo is left as it is. Nothing is
committed: that is yours to do.

Then work in it with --repo <folder>, as in "mandor tool create_workspace".

Options:
  --app <request|realtime> The app it is for
  --name <name>            What the repo is called (default: the name of the folder)
  -h, --help               Show this help
`;
