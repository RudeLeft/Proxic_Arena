// The Mechanics Lab's scripts, read from ci.yml's own Lab job: the scenarios it lists and
// the checks it runs over their games. ci/tests/check-luck.mjs uses it.

/** The Mechanics Lab job's part of ci.yml (from its key to the next job's). */
function labJob(ciText) {
  const start = ciText.indexOf("\n  mechanics-lab:\n");
  if (start < 0) throw new Error("ci.yml has no mechanics-lab job");
  const next = ciText.slice(start + 1).search(/\n {2}[a-z0-9-]+:\n/);
  return next < 0 ? ciText.slice(start) : ciText.slice(start, start + 1 + next);
}

/** The scenarios the Lab job lists, as it names them ("copies" is scripts/lab/check-copies.py). */
export function labNames(ciText) {
  const list = labJob(ciText).match(/printf '%s\\n' \\\n([\s\S]*?)\n\s*\| python3 -I ci\/tests\/lab-shard\.py/);
  if (!list) throw new Error("ci.yml's Lab job has no scenario list");
  return list[1].replace(/\\\n/g, " ").split(/\s+/).filter((n) => n && n !== "\\");
}

/** Every Lab script CI's Lab job runs: the scenarios it lists and the checks over their games. */
export function labScripts(ciText) {
  const job = labJob(ciText);
  const scenarios = labNames(ciText).map((n) => `scripts/lab/check-${n}.py`);
  const checks = [...job.matchAll(/scripts\/[a-z0-9_\/-]+\.py/g)].map((m) => m[0]);
  return [...new Set([...scenarios, ...checks])].sort();
}
