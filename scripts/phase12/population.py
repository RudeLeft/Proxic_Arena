"""Phase 12 discovery (read-only): the card population from Forge's card scripts.

Reads every card script in the pinned Forge source (never writes there) and
writes one JSON line per card script with its faces and, per face, the
behaviour keys found: keywords (K:), ability effects (A:/SVar AB$/SP$/DB$),
trigger modes (T:), static modes (S:), replacement events (R:).
Usage: python -I population.py <forge-src> <out-dir>
"""
import collections, json, os, re, sys

src, out = sys.argv[1], sys.argv[2]
cards = os.path.join(src, "forge-gui", "res", "cardsfolder")
tokens = os.path.join(src, "forge-gui", "res", "tokenscripts")
API = re.compile(r"\b(?:AB|SP|DB)\$\s*([A-Za-z]+)")
MODE = re.compile(r"\bMode\$\s*([A-Za-z]+)")
EVENT = re.compile(r"\bEvent\$\s*([A-Za-z]+)")


def parse(path):
    faces, face = [], None
    unknown = collections.Counter()
    with open(path, encoding="utf-8", errors="replace") as fh:
        for raw in fh:
            line = raw.rstrip("\n")
            if face is None or line.startswith("ALTERNATE") or line.startswith("SPECIALIZE"):
                if face is not None:
                    faces.append(face)
                face = {"name": None, "types": None, "cost": None, "keywords": [], "effects": [],
                        "triggers": [], "statics": [], "replacements": [], "altMode": None}
                if line.startswith(("ALTERNATE", "SPECIALIZE")):
                    continue
            key, _, value = line.partition(":")
            if key == "Name":
                face["name"] = value
            elif key == "Types":
                face["types"] = value
            elif key == "ManaCost":
                face["cost"] = value
            elif key == "AlternateMode":
                face["altMode"] = value
            elif key == "K":
                face["keywords"].append(value.split(":")[0].strip())
            elif key == "A":
                face["effects"] += API.findall(value)
            elif key == "T":
                face["triggers"] += MODE.findall(value)
                face["effects"] += API.findall(value)
            elif key == "S":
                face["statics"] += MODE.findall(value)
            elif key == "R":
                face["replacements"] += EVENT.findall(value)
            elif key == "SVar":
                face["effects"] += API.findall(value)
                face["triggers"] += [m for m in MODE.findall(value) if "Mode$" in value and "TrigMode" not in value and value.split(":", 1)[-1].lstrip().startswith("Mode$")]
            elif key in ("Oracle", "PT", "Loyalty", "Defense", "Colors", "Text", "DeckHints", "DeckNeeds",
                         "DeckHas", "AI", "Variant", "MeldPair", "AltName", "Draft", "FlavorName", "Handedness"):
                pass
            elif line.strip():
                unknown[key] += 1
    if face is not None:
        faces.append(face)
    return faces, unknown


def run(root, kind, sink, totals, unknown):
    n = 0
    for folder, _, files in sorted(os.walk(root)):
        for name in sorted(files):
            if not name.endswith(".txt"):
                continue
            faces, unk = parse(os.path.join(folder, name))
            unknown.update(unk)
            n += 1
            for f in faces:
                for field in ("keywords", "effects", "triggers", "statics", "replacements"):
                    f[field] = sorted(set(f[field]))
                    for v in f[field]:
                        totals[field][v] += 1
            sink.write(json.dumps({"kind": kind, "script": name[:-4], "faces": faces}, ensure_ascii=False) + "\n")
            totals["faces"][kind] += len(faces)
            if len(faces) > 1:
                totals["multiface"][kind] += 1
    totals["scripts"][kind] = n


totals = collections.defaultdict(collections.Counter)
unknown = collections.Counter()
os.makedirs(out, exist_ok=True)
with open(os.path.join(out, "population.jsonl"), "w", encoding="utf-8", newline="\n") as sink:
    run(cards, "card", sink, totals, unknown)
    run(tokens, "token", sink, totals, unknown)
summary = {k: dict(sorted(v.items(), key=lambda kv: (-kv[1], kv[0]))) for k, v in totals.items()}
summary["unparsedLineKeys"] = dict(unknown.most_common())
with open(os.path.join(out, "population-summary.json"), "w", encoding="utf-8", newline="\n") as fh:
    json.dump(summary, fh, indent=1, ensure_ascii=False)
print({k: (v if k in ("scripts", "faces", "multiface") else len(v)) for k, v in summary.items()})
