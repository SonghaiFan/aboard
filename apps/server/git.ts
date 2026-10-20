import { execFile } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { splitFrontmatter } from "./folder.js";

/**
 * The board's history is plain git: every change is a commit by whoever made it, and each reader's place
 * on each board is a ref (refs/aboard/seen/<board>/<name>, with "home" for the root). Commits never depend on the user's git setup: no signing, no hooks.
 */
const IGNORE = ["**/.aboard/server.json", "**/.aboard/lock", "**/.aboard/incoming/", ".DS_Store"];
function git(dir: string, args: string[], env: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => execFile("git", ["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "-c", "core.quotepath=off", ...args],
    { cwd: dir, env: { ...process.env, ...env }, maxBuffer: 64 << 20 }, (error, stdout, stderr) => error ? reject(new Error((stderr || error.message).trim())) : resolve(stdout)));
}
const slug = (name: string) => name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "someone";
const identity = (name: string) => ({ GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${slug(name)}@aboard.local`, GIT_COMMITTER_NAME: "Aboard", GIT_COMMITTER_EMAIL: "aboard@aboard.local" });

/** A git repository at `dir`, with Aboard's runtime files ignored. Made, with a first commit, when missing. */
export async function ensureRepo(dir: string) {
  await mkdir(dir, { recursive: true });
  const fresh = !await stat(join(dir, ".git")).catch(() => null);
  if (fresh) await git(dir, ["init", "-q", "-b", "main"]);
  const ignore = await readFile(join(dir, ".gitignore"), "utf8").catch(() => "");
  const missing = IGNORE.filter(line => !ignore.split("\n").includes(line));
  if (missing.length) await writeFile(join(dir, ".gitignore"), `${ignore}${ignore && !ignore.endsWith("\n") ? "\n" : ""}${missing.join("\n")}\n`);
  if (fresh) await commit(dir, "Aboard", "Start the board", true);
}
/** The person's name for their own edits: git's user.name, or "You". */
export async function personName(dir: string) { return (await git(dir, ["config", "user.name"]).catch(() => "")).trim() || "You"; }
/** Commit everything that changed, by `author`. Returns the new commit, or null when nothing changed. */
export async function commit(dir: string, author: string, message: string, allowEmpty = false, only?: string[]) {
  // `only` commits just those paths (layout moves), leaving content for its author's own commit.
  await git(dir, ["add", "-A", ...(only ? ["--", ...only] : [])]);
  const staged = await git(dir, ["diff", "--cached", "--quiet"]).then(() => false, () => true);
  if (!allowEmpty && !staged) return null;
  await git(dir, ["commit", "-q", ...(allowEmpty ? ["--allow-empty"] : []), "-m", message], identity(author));
  return head(dir);
}
/** The layout files of every board: what moving things around changes. */
export const LAYOUT = [":(glob)**/.aboard/layout.json", ":(glob).aboard/layout.json"];
/** A file as it was at a commit, or null. */
export async function fileAt(dir: string, rev: string, path: string) { return git(dir, ["show", `${rev}:${path}`]).catch(() => null); }
export async function dirty(dir: string) { return !!(await git(dir, ["status", "--porcelain"])).trim(); }
export async function head(dir: string) { return (await git(dir, ["rev-parse", "HEAD"])).trim(); }
const ref = (board: string, reader: string) => `refs/aboard/seen/${board || "home"}/${slug(reader)}`;
export async function seenBy(dir: string, board: string, reader: string) { return (await git(dir, ["rev-parse", "--verify", "-q", ref(board, reader)]).catch(() => "")).trim() || null; }
export async function markSeen(dir: string, board: string, reader: string, at: string) { await git(dir, ["update-ref", ref(board, reader), at]); }
/** Whether `rev` names a commit in this repository. */
export async function known(dir: string, rev: string) { return !!(await git(dir, ["rev-parse", "--verify", "-q", `${rev}^{commit}`]).catch(() => "")).trim(); }

/**
 * What changed between two commits, as board paths: added or changed items (pictures count their caption
 * file; renames count under the new name), and one line for each item that went (its old first line).
 * Aboard's own .aboard/ is left out; moving things around is not news.
 */
export async function changesBetween(dir: string, from: string, to: string, board = "", reader?: string) {
  // Paths come back relative to the board; the home board leaves the A- boards out.
  const scope = board ? [`:(glob)${board}/**`] : [".", ":(glob,exclude)A-*/**"];
  const local = (path: string) => board ? path.slice(board.length + 1) : path;
  const changed = new Set<string>(), removed: string[] = [];
  // A reader's own commits are not news to them: only what others did counts.
  const steps: [string, string][] = [];
  if (!reader) steps.push([from, to]);
  else {
    const mine = `${slug(reader)}@aboard.local`;
    for (const entry of (await git(dir, ["log", "--reverse", "--format=%H %P%x09%ae", `${from}..${to}`])).split("\n").filter(Boolean)) {
      const [ids, email] = entry.split("\t"), [commit, parent] = ids.split(" ");
      if (email !== mine && parent) steps.push([parent, commit]);
    }
  }
  for (const [before, after] of steps) {
  const out = await git(dir, ["diff", "--name-status", "-z", "-M", before, after, "--", ...scope, ":(glob,exclude)**/.aboard/**", ":(exclude).gitignore"]);
  const fields = out.split("\0").filter(Boolean);
  const owner = (path: string) => path.replace(/\.(png|jpe?g|gif|webp)\.md$/i, match => match.slice(0, -3));
  for (let index = 0; index < fields.length;) {
    const status = fields[index++];
    if (status.startsWith("R") || status.startsWith("C")) { index++; changed.add(owner(local(fields[index++]))); continue; }
    const full = fields[index++], path = local(full);
    if (status === "D") {
      if (/\.(png|jpe?g|gif|webp)\.md$/i.test(path)) continue;
      const was = path.endsWith(".md") ? await git(dir, ["show", `${before}:${full}`]).catch(() => "") : "";
      const line = was ? splitFrontmatter(was).body.split("\n", 1)[0].replace(/^# /, "").trim() : "";
      removed.push(`${path.endsWith(".md") ? "" : "picture "}"${line || path}" (${path})`.trim());
      changed.delete(path);
    } else changed.add(owner(path));
  }
  }
  return { changed: [...changed], removed };
}
/** How many things changed on each A- board between two commits (by others than `reader`). */
export async function boardsChanged(dir: string, from: string, to: string, reader?: string) {
  const mine = reader ? `${slug(reader)}@aboard.local` : null, paths = new Set<string>();
  for (const entry of (await git(dir, ["log", "--format=%H %P%x09%ae", `${from}..${to}`])).split("\n").filter(Boolean)) {
    const [ids, email] = entry.split("\t"), [commit, parent] = ids.split(" ");
    if (email === mine || !parent) continue;
    for (const path of (await git(dir, ["diff", "--name-only", "-z", parent, commit, "--", ":(glob)A-*/**", ":(glob,exclude)**/.aboard/**"])).split("\0").filter(Boolean)) paths.add(path);
  }
  const counts: Record<string, number> = {};
  for (const path of paths) { const board = path.slice(0, path.indexOf("/")); counts[board] = (counts[board] ?? 0) + 1; }
  return counts;
}
