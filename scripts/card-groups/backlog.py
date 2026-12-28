"""Read-only: card counts for the nine rule-book keywords with no
entry of the same name in Forge's keyword list, and for the status backlog.

Kept as evidence: the counts the coverage work was planned on came from this run,
and a rerun shows them again (the owner's choice). Nothing calls it.

Counts card scripts (not token scripts) in the pinned Forge source whose text
matches each pattern below. A count says how many cards USE the thing in their
script; it says nothing about how it looks on screen.

Usage: python -I -X utf8 backlog.py <forge-src> <out-dir>
Writes <out-dir>/status-and-keyword-counts.json and prints it.
"""
import collections, json, os, re, sys

M = re.M
NINE = {
    "Boast": r"Boast\$ True",
    "Cleave": r"PrecostDesc\$ Cleave",
    "Daybound": r"^K:Daybound",
    "Nightbound": r"^K:Nightbound",
    "Exhaust": r"Exhaust\$ True",
    "Forecast": r"Forecast\$ True",
    "Max speed": r"Condition\$ MaxSpeed|MaxSpeed",
    "Power-up": r"PowerUp\$ True",
    "Solved": r"IsSolved|Attributes\$ Solved",
    "Visit": r"^K:Visit",
}
STATUS = {
    "exerted": r"Exert<|Mode\$ Exerted|[.+]exerted",
    "goaded": r"\$ Goad\b|Goad\$|[.+](?:IsG|g)oaded",
    "monstrous": r"Monstrosity\$|IsMonstrous|Mode\$ BecomeMonstrous",
    "renowned": r"^K:Renown|IsRenowned|Mode\$ BecomeRenowned",
    "suspected": r"Attributes\$ Suspected|IsSuspected",
    "saddled": r"^K:Saddle|Attributes\$ Saddled|IsSaddled|Mode\$ (?:Becomes)?Saddled",
    "Class level": r"^Types:.*\bClass\b|ClassLevel",
    "Case solved": r"^Types:.*\bCase\b|IsSolved|Attributes\$ Solved",
    "doesn't untap": r"Event\$ Untap\b|doesn't untap during",
    "leaves at end of turn: unearth, dash, blitz, encore": r"^K:(?:Unearth|Dash|Blitz|Encore)",
    "leaves at end of turn: other effects (AtEOT)": r"AtEOT\$",
    "player hexproof or shroud": r"Mode\$ Continuous[^\n]*Affected\$ (?:You|Player|Opponent)[^\n]*AddKeyword\$[^|\n]*(?:Hexproof|Shroud)|AddKeyword\$[^|\n]*(?:Hexproof|Shroud)[^\n]*Affected\$ (?:You|Player|Opponent)",
    "can't lose the game / can't win": r"Event\$ Game(?:Loss|Win)",
    "life total can't change (gain, lose)": r"Mode\$ (?:CantChangeLife|CantGainLife|CantLoseLife)",
    "exhaust used": r"Exhaust\$ True",
    "power-up used": r"PowerUp\$ True",
    "battle protector": r"^Types:.*\bBattle\b",
    "player speed": r"Start your engines|MaxSpeed|\$ ChangeSpeed\b",
    "harnessed": r"Attributes\$ Harnessed|IsHarnessed",
    "detained": r"\$ Detain\b",
    "can't attack or block for a time": r"KW\$[^|\n]*can't (?:attack|block)",
    "chosen name": r"\$ NameCard\b",
    "chosen type": r"\$ ChooseType\b",
    "chosen colour": r"\$ ChooseColor\b",
    "plotted": r"^K:Plot|Attributes\$ Plotted|Mode\$ PlotZone",
    "warped": r"^K:Warp",
}


def main():
    src, out = sys.argv[1], sys.argv[2]
    root = os.path.join(src, "forge-gui", "res", "cardsfolder")
    nine = {k: re.compile(v, M) for k, v in NINE.items()}
    status = {k: re.compile(v, M) for k, v in STATUS.items()}
    counts, examples, total = collections.Counter(), collections.defaultdict(list), 0
    for folder, dirs, files in os.walk(root):
        dirs.sort()
        for name in sorted(files):
            if not name.endswith(".txt"):
                continue
            total += 1
            text = open(os.path.join(folder, name), encoding="utf-8", errors="replace").read()
            card = text.split("\n", 1)[0].replace("Name:", "")
            for table, tag in ((nine, "nine"), (status, "status")):
                for key, rx in table.items():
                    if rx.search(text):
                        counts[(tag, key)] += 1
                        if len(examples[(tag, key)]) < 4:
                            examples[(tag, key)].append(card)
    doc = {"cardScriptsRead": total,
           "nineKeywords": {k: {"cardScripts": counts[("nine", k)], "pattern": NINE[k], "examples": examples[("nine", k)]} for k in NINE},
           "statusBacklog": {k: {"cardScripts": counts[("status", k)], "pattern": STATUS[k], "examples": examples[("status", k)]} for k in STATUS}}
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "status-and-keyword-counts.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    for tag in ("nineKeywords", "statusBacklog"):
        for k, v in doc[tag].items():
            print(tag, "|", k, "|", v["cardScripts"], "|", ", ".join(v["examples"]))


if __name__ == "__main__":
    main()
