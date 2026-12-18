"""Phase 12 discovery (read-only): the card population from Forge's card scripts.

Reads every card script and token script in the pinned Forge source (never
writes there) and writes one JSON line per script: its faces and, per face,
every rules line classified by its real structure:

  ability      A: lines, and named sub-abilities (SVar lines that start AB$/SP$/DB$)
  trigger      T: lines, and SVar lines whose Mode$ is one of Forge's trigger kinds
  static       S: lines, and SVar lines whose Mode$ is one of Forge's static kinds
  replacement  R: lines, and SVar lines that start Event$
  keyword      K: lines
  value        every other SVar (numbers, counts, AI hints): kept, not a behaviour

The trigger / static / replacement kind names are read from Forge's own enums
(TriggerType, StaticAbilityMode, ReplacementType), so a "Continuous" line inside
a named sub-ability is a static, not a trigger (Finding 5).

Usage: python -I -X utf8 population.py <forge-src> <out-dir> [<summary-dir>]
Writes <out-dir>/population.jsonl and population-summary.json (the summary is
also written to <summary-dir> when given).
"""
import collections, json, os, re, sys

HEAD_KEYS = ("Oracle", "PT", "Loyalty", "Defense", "Colors", "Text", "DeckHints", "DeckNeeds",
             "DeckHas", "AI", "MeldPair", "AltName", "Draft", "FlavorName", "Handedness",
             "HandLifeModifier", "DeckRule", "Lights", "SETCOLORID")
# Parameters whose VALUE the register needs; every parameter NAME is kept as well.
KEEP = ("ValidTgts", "TgtPrompt", "TargetMin", "TargetMax", "TgtZone", "TargetType", "TargetsWithDefinedController",
        "Defined", "Choices", "CharmNum", "MinCharmNum", "Optional", "OptionalDecider", "UnlessCost", "UnlessPayer",
        "Announce", "DividedAsYouChoose", "ChoiceZone", "Hidden", "Origin", "Destination", "ChangeType",
        "ChangeNum", "Duration", "KW", "Keywords", "AddKeyword", "RemoveKeyword", "CounterType", "CounterNum",
        "TokenScript", "Cost", "Mode", "Event", "Execute", "SubAbility", "Chooser", "Phase", "Attributes",
        "AddAbility", "AddTrigger", "AddStaticAbility", "AddReplacementEffect", "AddType", "AddPower",
        "AddToughness", "Affected", "Condition", "Boast", "Exhaust", "PowerUp", "Forecast", "Planeswalker",
        "ValidCard", "ReplaceWith", "Layer", "Produced", "Amount", "NumCards", "NumDmg", "AILogic",
        "StaticAbilities", "Triggers", "ReplacementEffects", "Abilities", "RememberObjects", "Reveal",
        "Mandatory", "DestinationZone", "LibraryPosition", "NewController", "GainControl", "Tapped",
        "AtRandom", "Random", "ValidDescription", "Activation", "Activator", "ActivationZone", "ActivationLimit",
        "SorcerySpeed", "PlayerTurn", "RepeatSubAbility", "RepeatOptional", "ChoosePlayer", "Object",
        "ChangeValid", "Valid", "ValidSA", "Type", "ChoiceTitle", "AnyNumber", "Min", "Max", "UpTo",
        "Secondary", "Static", "CantHappen", "EffectZone", "OptionalCost", "StackDescription",
        "PrecostDesc", "Fizzle", "IsPresent", "CheckSVar", "TriggerZones", "OpponentTurn", "Named", "IsCurse",
        "Defender", "Attacking", "Ultimate", "Unique", "ETB", "WithCountersType", "RememberChanged", "Imprint",
        "ConditionDefined", "ChoiceRestriction", "Exactly", "AlternateMode", "Alternative", "Kicker")
COST_PART = re.compile(r"([A-Za-z]+)<([^>]*)>")


def enum_names(path):
    """Constant names of a Java enum whose constants are written Name(...) or Name, one per line."""
    names, started = [], False
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if not started:
                started = re.search(r"\benum\s+\w+", line) is not None
                continue
            m = re.match(r"\s*([A-Z][A-Za-z0-9]*)\s*(\(.*\))?\s*[,;]\s*(//.*)?$", line)
            if m:
                names.append(m.group(1))
                if line.rstrip().endswith(";") or ");" in line:
                    break
            elif line.strip() == ";":
                break
    return names


def params(text):
    out = {}
    for part in text.split("|"):
        key, sep, value = part.partition("$")
        if sep:
            out[key.strip()] = value.strip()
    return out


def cost_parts(cost):
    """A Cost$ value as a sorted list of part kinds: Mana, Tap, Untap, and Forge's own part names."""
    kinds = set()
    for name, _ in COST_PART.findall(cost):
        kinds.add(name)
    rest = COST_PART.sub(" ", cost).split()
    for token in rest:
        if token == "T":
            kinds.add("Tap")
        elif token == "Q":
            kinds.add("Untap")
        elif token in ("0", "no", "cost"):
            kinds.add("Free")
        elif token in ("XChoice", "Mandatory", "True"):
            continue
        else:
            kinds.add("Mana")
            if "X" in token:
                kinds.add("ManaX")
    return sorted(kinds)


def classify(key, name, value, kinds):
    """One rules line as a record: {src, cls, key, name?, p: kept values, keys: every parameter name}."""
    rec = {"src": key}
    if name is not None:
        rec["name"] = name
    if key == "K":
        head, _, args = value.partition(":")
        rec.update(cls="keyword", key=head.strip())
        if args:
            rec["args"] = args.strip()
        return rec
    p = params(value)
    start = value.lstrip()
    m = re.match(r"(AB|SP|DB|ST)\$\s*([A-Za-z]+)", start)
    if m and key in ("A", "SVar"):
        rec.update(cls="ability", key=m.group(2), form=m.group(1))
    elif key == "T" or (key == "SVar" and "Mode" in p and start.startswith("Mode$") and p["Mode"] in kinds["trigger"]
                        and not (p["Mode"] in kinds["static"] and "Execute" not in p and "TriggerDescription" not in p
                                 and "TriggerZones" not in p)):
        rec.update(cls="trigger", key=p.get("Mode", "?"))
    elif key == "S" or (key == "SVar" and start.startswith("Mode$")
                        and all(m.strip() in kinds["static"] for m in p.get("Mode", "?").split(","))):
        rec.update(cls="static", key=p.get("Mode", "?"))
    elif key == "R" or (key == "SVar" and start.startswith("Event$")):
        rec.update(cls="replacement", key=p.get("Event", "?"))
    elif key == "SVar" and start.startswith("Mode$"):
        rec.update(cls="unclassified", key=p.get("Mode", "?"), raw=value)
    elif key == "A":
        rec.update(cls="unclassified", key="?", raw=value)
    else:
        return {"src": key, "name": name, "cls": "value", "key": value.split("$")[0][:24] if "$" in value else "literal"}
    rec["p"] = {k: p[k] for k in KEEP if k in p}
    rec["keys"] = " ".join(sorted(p))
    if "Cost" in p:
        rec["cost"] = cost_parts(p["Cost"])
    if "UnlessCost" in p:
        rec["unless"] = cost_parts(p["UnlessCost"])
    return rec


def new_face(section):
    return {"section": section, "name": None, "types": None, "cost": None, "pt": None, "loyalty": None,
            "defense": None, "lines": []}


def parse(path, kinds):
    """(altMode, faces, variants, unknown-line-keys) of one script."""
    faces, face, alt = [], None, None
    variants, unknown = [], collections.Counter()
    with open(path, encoding="utf-8", errors="replace") as fh:
        for raw in fh:
            line = raw.rstrip("\r\n")
            if face is None:
                face = new_face("main")
            if line.startswith("ALTERNATE") or line.startswith("SPECIALIZE"):
                faces.append(face)
                face = new_face(line.strip())
                continue
            if not line.strip() or line.startswith("#"):
                continue
            key, _, value = line.partition(":")
            if key == "Name":
                face["name"] = value
            elif key == "Types":
                face["types"] = value
            elif key == "ManaCost":
                face["cost"] = value
            elif key == "PT":
                face["pt"] = value
            elif key == "Loyalty":
                face["loyalty"] = value
            elif key == "Defense":
                face["defense"] = value
            elif key == "AlternateMode":
                alt = value.strip()
            elif key == "CopyFaceFrom":
                # This face is another script's face, by name (groups.py fills it in).
                face["copyFaceFrom"] = value.strip()
            elif key == "Variant":
                # Variant:<variant name>:<line of that variant>: a functional variant of this face.
                vname, _, vline = value.partition(":")
                vkey, _, vvalue = vline.partition(":")
                variants.append(vname)
                if vkey in ("A", "T", "S", "R", "K"):
                    rec = classify(vkey, None, vvalue, kinds)
                    rec["variant"] = vname
                    face["lines"].append(rec)
                elif vkey == "SVar":
                    sname, _, svalue = vvalue.partition(":")
                    rec = classify("SVar", sname, svalue, kinds)
                    rec["variant"] = vname
                    face["lines"].append(rec)
            elif key in ("A", "T", "S", "R", "K"):
                face["lines"].append(classify(key, None, value, kinds))
            elif key == "SVar":
                sname, _, svalue = value.partition(":")
                face["lines"].append(classify("SVar", sname, svalue, kinds))
            elif key in HEAD_KEYS:
                pass
            else:
                unknown[key] += 1
    if face is not None:
        faces.append(face)
    return alt, faces, sorted(set(variants)), unknown


def run(root, kind, kinds, sink, totals, unknown):
    n = 0
    for folder, dirs, files in os.walk(root):
        dirs.sort()
        for name in sorted(files):
            if not name.endswith(".txt"):
                continue
            alt, faces, variants, unk = parse(os.path.join(folder, name), kinds)
            unknown.update(unk)
            n += 1
            for f in faces:
                seen = set()
                for line in f["lines"]:
                    seen.add((line["cls"], line["key"]))
                    if line["cls"] == "unclassified":
                        totals["unclassifiedLines"][line["key"]] += 1
                for cls, key in seen:
                    totals[cls][key] += 1
            rec = {"kind": kind, "script": name[:-4], "folder": os.path.basename(folder), "altMode": alt,
                   "faces": faces}
            if variants:
                rec["variants"] = variants
            sink.write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")
            totals["faces"][kind] += len(faces)
            totals["altMode"][alt or "none"] += 1
            if len(faces) > 1:
                totals["multiface"][kind] += 1
    totals["scripts"][kind] = n


def forge_kinds(src):
    game = os.path.join(src, "forge-game", "src", "main", "java", "forge", "game")
    return {"trigger": set(enum_names(os.path.join(game, "trigger", "TriggerType.java"))),
            "static": set(enum_names(os.path.join(game, "staticability", "StaticAbilityMode.java"))),
            "replacement": set(enum_names(os.path.join(game, "replacement", "ReplacementType.java")))}


def main():
    src, out = sys.argv[1], sys.argv[2]
    extra = sys.argv[3] if len(sys.argv) > 3 else None
    kinds = forge_kinds(src)
    totals = collections.defaultdict(collections.Counter)
    unknown = collections.Counter()
    os.makedirs(out, exist_ok=True)
    res = os.path.join(src, "forge-gui", "res")
    with open(os.path.join(out, "population.jsonl"), "w", encoding="utf-8", newline="\n") as sink:
        run(os.path.join(res, "cardsfolder"), "card", kinds, sink, totals, unknown)
        run(os.path.join(res, "tokenscripts"), "token", kinds, sink, totals, unknown)
    summary = {"note": "Counts are faces that carry the kind at least once (scripts/faces/multiface/altMode are script counts).",
               "forgeEnums": {k: len(v) for k, v in kinds.items()},
               "bothTriggerAndStaticNames": sorted(kinds["trigger"] & kinds["static"])}
    order = ("scripts", "faces", "multiface", "altMode", "keyword", "ability", "trigger", "static", "replacement",
             "value", "unclassified", "unclassifiedLines")
    for k in order:
        v = totals.get(k, {})
        if k == "value":
            summary["valueLines"] = sum(v.values())
            continue
        summary[k] = dict(sorted(v.items(), key=lambda kv: (-kv[1], kv[0])))
    summary["unparsedLineKeys"] = dict(unknown.most_common())
    for folder in filter(None, (out, extra)):
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, "population-summary.json"), "w", encoding="utf-8", newline="\n") as fh:
            json.dump(summary, fh, indent=1, ensure_ascii=False)
            fh.write("\n")
    print({k: (v if k in ("scripts", "faces", "multiface", "altMode", "forgeEnums", "bothTriggerAndStaticNames",
                          "valueLines", "unclassifiedLines", "note") else len(v)) for k, v in summary.items()})


if __name__ == "__main__":
    main()
