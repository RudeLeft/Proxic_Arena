// The Mechanics Lab's scripts, read from ci.yml's own Lab job: the scenarios it lists and
// the checks it runs over their games. Kept from spec 0269's ci/lab-first.mjs when spec 0280
// (the owner's choice) folded the Lab-first run into ci/run/test-first.mjs; ci/tests/check-luck.mjs uses it.

/** The Mechanics Lab job's part of ci.yml (from its key to the next job's). */
function labJob(ciText) {
  const start = ciText.indexOf("\n  mechanics-lab:\n");
  if (start < 0) throw new Error("ci.yml has no mechanics-lab job");
  const next = ciText.slice(start + 1).search(/\n {2}[a-z0-9-]+:\n/);
  return next < 0 ? ciText.slice(start) : ciText.slice(start, start + 1 + next);
}

/** Every Lab script CI's Lab job runs: the scenarios it lists and the checks over their games. */
export function labScripts(ciText) {
  const job = labJob(ciText);
  const list = job.match(/printf '%s\\n' \\\n([\s\S]*?)\n\s*\| python3 -I ci\/tests\/lab-shard\.py/);
  if (!list) throw new Error("ci.yml's Lab job has no scenario list");
  const names = list[1].replace(/\\\n/g, " ").split(/\s+/).filter((n) => n && n !== "\\");
  const scenarios = names.map((n) => `scripts/lab/check-${n}.py`);
  const checks = [...job.matchAll(/scripts\/[a-z0-9_\/-]+\.py/g)].map((m) => m[0]);
  return [...new Set([...scenarios, ...checks])].sort();
}
