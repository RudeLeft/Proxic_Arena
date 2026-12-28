"""Regenerate GeneratedControllerBase's loud stops from Forge's PlayerController. Spec 0129.

    javap -cp <forge-game-X.jar> forge.game.player.PlayerController > spikes/forge-phase0a/gen/pc.txt
    python -I scripts/engine/generate-controller-base.py spikes/forge-phase0a/gen/pc.txt \\
        forge-worker/src/main/java/net/barnflix/proxic/worker/game/ask/GeneratedControllerBase.java \\
        [spikes/forge-phase0a/gen/pc.json]

Phase 0A generated GeneratedControllerBase from `javap` output (PHASE_0A
§0A.6): one LOUD override (AGENTS STUB-002) for every abstract method of
Forge's PlayerController. The file says "Regenerate if the Forge pin
moves", but the script that did it was never kept; this is it, written for
the move to forge-2.0.16 and checked by regenerating the 2.0.15 file from
the 2.0.15 `javap` output byte for byte (spec 0129, As built).

The file's hand-kept top -- `loud`, `about`, the watcher, the survey mode
-- is everything before the first generated `@Override`, and is kept as
it is. Everything after it is rewritten: one override per abstract
method, in javap's order, passing every argument to `loud` (PHASE_08
P8-G) and returning Java's default for the type. The diff after a pin
move IS the change in Forge's decision surface. The count in the class
comment ("Every one of Forge's N abstract") is rewritten too.

With a third argument, the parsed signatures are also written as JSON
(the format of spikes/forge-phase0a/gen/pc.json).
"""
import json
import re
import sys

ABSTRACT = re.compile(r"^\s*public abstract (?P<generic><[^>]*(?:<[^>]*>[^>]*)*>\s+)?(?P<ret>\S+(?:<.*?>)?)\s+"
                      r"(?P<name>\w+)\((?P<params>.*)\);\s*$")
DEFAULTS = {"void": None, "boolean": "false", "int": "0", "long": "0", "short": "0", "byte": "0",
            "char": "0", "float": "0", "double": "0"}
FIRST = "\n    @Override\n"


def split_params(text):
    """javap's comma-separated parameter types, keeping generics whole."""
    params, depth, current = [], 0, ""
    for ch in text:
        if ch == "<":
            depth += 1
        elif ch == ">":
            depth -= 1
        if ch == "," and depth == 0:
            params.append(current.strip())
            current = ""
        else:
            current += ch
    if current.strip():
        params.append(current.strip())
    return params


def signatures(javap):
    out = []
    for line in javap.splitlines():
        if " abstract class " in line:
            continue
        m = ABSTRACT.match(line)
        if m:
            out.append({"generic": (m.group("generic") or "").strip(), "ret": m.group("ret"),
                        "name": m.group("name"), "params": split_params(m.group("params"))})
    if not out:
        sys.exit("no abstract methods found; is this javap output of PlayerController?")
    return out


def source(java_type):
    """javap names a nested class Outer$Inner; Java source writes Outer.Inner."""
    return java_type.replace("$", ".")


def method(sig):
    args = [f"{source(p)} a{i}" for i, p in enumerate(sig["params"])]
    names = "".join(f", a{i}" for i in range(len(sig["params"])))
    generic = sig["generic"] + " " if sig["generic"] else ""
    body = [f'        loud("{sig["name"]}"{names});']
    default = DEFAULTS.get(sig["ret"], "null")
    if sig["ret"] != "void":
        body.append(f"        return {default};")
    return ("\n    @Override\n"
            f"    public {generic}{source(sig['ret'])} {sig['name']}({', '.join(args)}) {{\n"
            + "\n".join(body) + "\n    }\n")


def main():
    javap_path, target = sys.argv[1], sys.argv[2]
    with open(javap_path, encoding="utf-8") as f:
        sigs = signatures(f.read())
    with open(target, encoding="utf-8", newline="") as f:
        current = f.read()
    newline = "\r\n" if "\r\n" in current else "\n"
    current = current.replace("\r\n", "\n")
    if FIRST not in current:
        sys.exit(f"{target}: no generated @Override found to start from")
    top = current[: current.index(FIRST)]
    top = re.sub(r"Every one of Forge's \d+ abstract", f"Every one of Forge's {len(sigs)} abstract", top)
    top = re.sub(r"the \d+ generated overrides", f"the {len(sigs)} generated overrides", top)
    text = top + "".join(method(s) for s in sigs) + "}\n"
    with open(target, "w", encoding="utf-8", newline="") as f:
        f.write(text.replace("\n", newline))
    if len(sys.argv) > 3:
        with open(sys.argv[3], "w", encoding="utf-8", newline="\n") as f:
            json.dump([{"ret": (s["generic"] + " " if s["generic"] else "") + s["ret"], "name": s["name"], "params": s["params"]} for s in sigs], f)
    print(f"{len(sigs)} abstract PlayerController methods written to {target}")


if __name__ == "__main__":
    main()
