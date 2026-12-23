"""Scores en direct des petits championnats : une seule lecture API-Football pour toute la journee, ecrite dans direct.json (branche direct).
Ne lit rien quand aucun de ces matchs n'est en cours, pour menager les 100 lectures gratuites."""
import json, os, sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import apifootball

now = datetime.now(timezone.utc)
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site", "data", "app.json"), encoding="utf-8") as f:
    d = json.load(f)
small = {x["af"]: datetime.fromisoformat(x["ko"]) for x in d["fixtures"] + d["autres"] if x.get("af")}
if not any(ko <= now <= ko + timedelta(hours=2, minutes=30) for ko in small.values()):
    print("aucun petit match en cours")
    sys.exit()
raw, _, err = apifootball.call("fixtures", date=now.strftime("%Y-%m-%d"))
if err or not raw:
    print("lecture impossible", err)
    sys.exit()
out = {}
for x in raw:
    i, st = x["fixture"]["id"], x["fixture"]["status"]
    s = apifootball.state(x)
    if i in small and s["st"] != "pre":
        out[i] = [s["st"], st["short"], st.get("elapsed"), s["hs"], s["as_"]]
with open("direct.json", "w", encoding="utf-8") as f:
    json.dump(dict(at=now.isoformat(), m=out), f, separators=(",", ":"))
print(len(out), "matchs, lectures restantes", apifootball.LEFT)
