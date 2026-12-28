"""Spec 0266 item 10, step 1 -- how many targeted spells give the Next label a clean verb line.

Kept as evidence: Decision 135's numbers came from this run, and a rerun shows
them again (spec 0267, Decision 138 Q8). Nothing calls it.

    python -I -X utf8 scripts/engine/measure-next-verbs.py <forge-res-root> [--seed N]
    python -I -X utf8 scripts/engine/measure-next-verbs.py --self-test <forge-res-root>

Reads the pinned Forge's card scripts (`<res>/cardsfolder`, read-only), less the
families docs/architecture/RULES_COVERAGE.md "Cards Arena does not cover" lists
(planes, phenomena, schemes, Conspiracies, draft bonuses, ante cards), and
counts, among spells whose words have a target, how many give a clean verb line
by spec 0266's rule; triggered and activated abilities with targets are counted
apart. Prints the totals, the share, the 20 commonest reasons a line is not
clean and 50 clean lines picked at random (the seed fixed, so a rerun prints the
same 50), for a person to read.

The words are the game's own for the stack item: the ability's description in
the card script (SpellDescription / TriggerDescription, its sub-abilities'
appended, CARDNAME as the card's name), as Forge builds the stack item's words;
never Scryfall's. The clean rule: the targeted part is one sentence, either
"<this card> <verb> ... target <noun>[ <rest>]" or "<Verb> target <noun>[ <rest>]",
one target phrase, one verb from VERBS, and no second effect in that sentence
("and", "then", "if", "unless", "for each"). Its line: the verb in its "-s"
form, the card's name dropped, the target phrase replaced by the target's name.
"""
import collections
import os
import random
import re
import sys

# The verbs a clean line may use, as the card writes them and in their "-s" form.
VERBS = {
    "counter": "counters", "destroy": "destroys", "exile": "exiles", "return": "returns",
    "tap": "taps", "untap": "untaps", "sacrifice": "sacrifices", "put": "puts",
    "regenerate": "regenerates", "shuffle": "shuffles", "gain control of": "gains control of",
    "deal": "deals",
}
SECOND_EFFECT = re.compile(r"\b(and|then|if|unless|for each)\b", re.I)
# What a target phrase may hold after "target": its kinds, colours, states, and "or" between them.
NOUN_WORD = re.compile(
    r"^(?:non)?(?:creature|artifact|enchantment|land|planeswalker|player|opponent|spell|permanent|card|"
    r"battle|instant|sorcery|token|attacking|blocking|tapped|untapped|legendary|basic|white|blue|black|red|"
    r"green|colorless|multicolored|monocolored|historic|Aura|Equipment|Vehicle|[A-Z][a-z]+)s?,?$"
)
WHOSE = re.compile(r"^(you control|you don't control|an opponent controls|your opponents control|you own|"
                   r"an opponent owns|that player controls|defending player controls)\b")
# What may follow the target phrase: where it goes or where it is from, never a qualifier of it.
REST_OK = re.compile(r"^(?:$|\.|from\b|to\b|on\b|into\b|onto\b|until\b|under\b|in\b|face down\b)")
EXCLUDED_TYPES = {"Plane", "Phenomenon", "Scheme", "Conspiracy"}


def faces(text):
    """Each face of a card script: its head keys and its lines."""
    out = []
    for part in re.split(r"^ALTERNATE\s*$", text, flags=re.M):
        face = {"lines": [], "svars": {}}
        for line in part.splitlines():
            key, _, value = line.partition(":")
            if key == "SVar":
                name, _, body = value.partition(":")
                face["svars"][name] = body
            elif key in ("A", "T", "K"):
                face["lines"].append((key, value))
            elif key in ("Name", "Types", "Oracle", "Draft"):
                face[key] = value
        out.append(face)
    return out


def params(body):
    return {k.strip(): v.strip() for k, _, v in (p.partition("$") for p in body.split("|")) if k.strip()}


def chain(first, svars):
    """An ability and its sub-abilities, in order (SubAbility$ names an SVar)."""
    out, seen, body = [], set(), first
    while body is not None:
        p = params(body)
        out.append(p)
        sub = p.get("SubAbility")
        if not sub or sub in seen:
            break
        seen.add(sub)
        body = svars.get(sub)
    return out


def words_of(parts, desc_key, name):
    text = " ".join(p[desc_key] for p in parts if p.get(desc_key)) if desc_key else ""
    return re.sub(r"\bCARDNAME\b|\bNICKNAME\b", name, text).replace("  ", " ").strip()


def excluded(face):
    types = set(face.get("Types", "").split())
    oracle = face.get("Oracle", "")
    return bool(types & EXCLUDED_TYPES) or "Draft" in face or re.search(r"\bante\b", oracle, re.I) is not None


def sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!])\s+(?=[A-Z{])", text) if s.strip()]


def target_phrase(sentence):
    """(start, end) of the one target phrase, or a reason there is not exactly one."""
    found = list(re.finditer(r"\bany target\b|\btargets?\b", sentence, re.I))
    if not found:
        return "no target in its words"
    if len(found) > 1:
        return "more than one target phrase"
    m = found[0]
    if m.group(0) == "any target":
        return m.start(), m.end()
    if m.group(0).lower() == "targets":
        return "several targets"
    if re.search(r"\b(up to|any number of|another|other)\s+(?:\w+\s+)?$", sentence[: m.start()]):
        return "up to / another target"
    end, rest = m.end(), sentence[m.end():]
    words = 0
    while True:
        w = re.match(r"\s+(or\s+)?(\S+)", rest)
        if not w or not NOUN_WORD.match(w.group(2)) or w.group(2).rstrip(",.") in ("If", "Then"):
            break
        end += w.end()
        rest = sentence[end:]
        words += 1
        if w.group(2).endswith(","):
            continue
    if words == 0:
        return "no noun after target"
    if sentence[end - 1] == ",":
        end -= 1
    whose = WHOSE.match(sentence[end:].lstrip())
    if whose:
        end = end + (len(sentence[end:]) - len(sentence[end:].lstrip())) + whose.end()
    return m.start(), end


def verb_line(text, name):
    """(line, None) when clean, else (None, reason)."""
    targeted = [s for s in sentences(text) if re.search(r"\btargets?\b", s, re.I)]
    if not targeted:
        return None, "no target in its words"
    if len(targeted) > 1:
        return None, "targets in more than one sentence"
    s = re.sub(r"^(When|Whenever|At)\b[^,]*,\s*", "", targeted[0])
    s = re.sub(r"\.$", "", s)
    span = target_phrase(s)
    if isinstance(span, str):
        return None, span
    start, end = span
    head, rest = s[:start].rstrip(), s[end:].strip()
    if not head:
        return None, "starts with its target (\"Target creature gets ...\")"
    if not REST_OK.match(rest):
        return None, "words after the target qualify it (" + (rest.split() or ["?"])[0] + ")"
    if SECOND_EFFECT.search(head) or SECOND_EFFECT.search(rest):
        return None, "a second effect (and / then / if / unless / for each)"
    own = None
    for self_name in (name, "this spell", "this creature", "this permanent", "this artifact",
                      "this enchantment", "this land", "this planeswalker", "it"):
        if head.lower().startswith(self_name.lower() + " "):
            own, head = self_name, head[len(self_name) + 1:]
            break
    for plain, said in sorted(VERBS.items(), key=lambda kv: -len(kv[0])):
        form = said if own else plain
        if re.match(re.escape(form) + r"\b", head, re.I):
            if own is None and not head[:1].isupper():
                break
            between = head[len(form):].strip()
            if re.search(r"\bor\b", between) or re.search(r"\b(" + "|".join(VERBS) + r")\b", between, re.I):
                return None, "two verbs"
            line = " ".join(x for x in (said, between, "‹" + s[start:end] + "›", rest) if x)
            return line, None
        if own is None and re.match(r"(Target|Any)\b", head + s[start:start + 6]):
            break
    first = (head.split() or ["target"])[0]
    return None, "not one of the verbs (" + first.lower() + ")"


def targeted(parts):
    return any("ValidTgts" in p or "TargetType" in p for p in parts)


def several(parts):
    tgt = [p for p in parts if "ValidTgts" in p or "TargetType" in p]
    return len(tgt) > 1 or any(p.get("TargetMax", "1") not in ("1",) for p in tgt) or any(
        "DividedAsYouChoose" in p for p in tgt)


def measure(res):
    found = {"spell": [], "trigger": [], "ability": []}
    folder = os.path.join(res, "cardsfolder")
    for root, _, files in os.walk(folder):
        for fname in sorted(files):
            if not fname.endswith(".txt"):
                continue
            text = open(os.path.join(root, fname), encoding="utf-8", errors="replace").read()
            for face in faces(text):
                if excluded(face) or "Name" not in face:
                    continue
                found_face(face, found)
    return found


def found_face(face, found):
    name, types = face["Name"], face.get("Types", "").split()
    spell = "Instant" in types or "Sorcery" in types
    svars = face["svars"]
    for key, body in face["lines"]:
        if key == "K" and body.startswith("Enchant") and "Aura" in types:
            found["spell"].append((name, None, "an Aura (keeps the arrow)"))
        if key == "A":
            p = params(body)
            kind = "spell" if body.lstrip().startswith("SP$") and spell else (
                "ability" if body.lstrip().startswith("AB$") else None)
            if kind is None:
                continue
            if p.get("SP") == "Charm" or p.get("AB") == "Charm":
                subs = [chain(svars[c], svars) for c in p.get("Choices", "").split(",") if c in svars]
                if any(targeted(c) for c in subs):
                    found[kind].append((name, None, "modal (keeps its modes line)"))
                continue
            parts = chain(body, svars)
            if targeted(parts):
                found[kind].append(judge(name, parts, "SpellDescription"))
        if key == "T":
            p = params(body)
            ex = p.get("Execute")
            if ex in svars:
                parts = chain(svars[ex], svars)
                if targeted(parts):
                    text = re.sub(r"\bCARDNAME\b", name, p.get("TriggerDescription", ""))
                    found["trigger"].append(judge(name, parts, None, text))


def judge(name, parts, desc_key, text=None):
    words = text if text is not None else words_of(parts, desc_key, name)
    if several(parts):
        return name, None, "several targets or split damage (keeps the arrow)"
    if not words:
        return name, None, "no words"
    line, why = verb_line(words, name)
    if line and len(sentences(words)) > 1:
        line += "  [its words say more: " + words + "]"
    return (name, line, None) if line else (name, None, why)


def report(found, seed):
    for kind in ("spell", "trigger", "ability"):
        rows = found[kind]
        clean = [r for r in rows if r[1]]
        share = 100.0 * len(clean) / len(rows) if rows else 0
        print(f"{kind} with a target: {len(rows)}; clean verb line: {len(clean)} ({share:.1f}%)")
    rows = found["spell"]
    plain = [r for r in rows if r[2] != "an Aura (keeps the arrow)"]
    print(f"spell, Auras left out: {len(plain)}; clean: {len([r for r in plain if r[1]])}"
          f" ({100.0 * len([r for r in plain if r[1]]) / max(1, len(plain)):.1f}%)")
    print("\nThe 20 commonest reasons a targeted spell is not clean:")
    for why, n in collections.Counter(r[2] for r in rows if r[2]).most_common(20):
        print(f"  {n:5d}  {why}")
    clean = sorted({(r[0], r[1]) for r in rows if r[1]})
    more = len([r for r in clean if "[its words say more" in r[1]])
    print(f"\nClean spell lines whose words say more than the line (another sentence): {more} of {len(clean)}")
    print("\n50 clean spell lines picked at random (seed %d):" % seed)
    for name, line in random.Random(seed).sample(clean, min(50, len(clean))):
        print(f"  {name}: {line}")


# Ten known cards: five clean, five not (spec 0266 item 10's self-test).
KNOWN = {
    "counterspell": "counters ‹target spell›",
    "lightning_bolt": "deals 3 damage to ‹any target›",
    "disenchant": "destroys ‹target artifact or enchantment›",
    "doom_blade": "destroys ‹target nonblack creature›",
    "unsummon": "returns ‹target creature› to its owner's hand",
    "fireball": None, "giant_growth": None, "hyena_umbra": None, "cryptic_command": None, "mana_leak": None,
}


def self_test(res):
    bad = 0
    for stem, want in KNOWN.items():
        path = os.path.join(res, "cardsfolder", stem[0], stem + ".txt")
        found = {"spell": [], "trigger": [], "ability": []}
        for face in faces(open(path, encoding="utf-8").read()):
            found_face(face, found)
        got = [r[1] for r in found["spell"]]
        ok = got == [want] if want else (got and all(g is None for g in got))
        print(("ok   " if ok else "FAIL ") + f"{stem}: {got} {found['spell'][0][2] if not want and got else ''}")
        bad += not ok
    return 1 if bad else 0


def main(argv):
    if argv[:1] == ["--self-test"]:
        return self_test(argv[1])
    seed = int(argv[argv.index("--seed") + 1]) if "--seed" in argv else 266
    report(measure(argv[0]), seed)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
