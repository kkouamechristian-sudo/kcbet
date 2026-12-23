"""Lecture des tableaux de scores ESPN (acces public non officiel) et rapprochement des noms d'equipes."""
import json, re, unicodedata, urllib.request

BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/"
UA = {"User-Agent": "Mozilla/5.0"}
STOP = r"\b(fc|afc|cf|sc|ac|as|ssc|sv|vfb|vfl|tsg|rc|ud|cd|ca|sd|fk|club|de|the|city|united|town|real|atletico|ath|athletic|rj|mg|pr)\b"


def scoreboard(slug, day):
    with urllib.request.urlopen(urllib.request.Request(f"{BASE}{slug}/scoreboard?dates={day}", headers=UA), timeout=30) as r:
        return json.load(r)


def month(slug, ym):
    """Tous les matchs d'un mois (AAAAMM) en une seule lecture."""
    return scoreboard(slug, f"{ym}&limit=900")


def norm(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return " ".join(re.sub(STOP, " ", s).split())


def _bi(s):
    t = s.replace(" ", "")
    return {t[i:i + 2] for i in range(len(t) - 1)}


def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b or a in b or b in a:
        return 1.0
    x, y = _bi(a), _bi(b)
    return 2 * len(x & y) / (len(x) + len(y)) if x or y else 0.0


def same_match(h1, a1, h2, a2):
    s, t = sim(h1, h2), sim(a1, a2)
    return (max(s, t) >= .7 or min(s, t) >= .5), s + t


def score90(e):
    """Score apres 90 minutes, ou None s'il ne peut pas etre etabli. Un but de la prolongation ne compte pas."""
    st = e.get("status", {}).get("type", {})
    if not st.get("completed"):
        return None
    name = st.get("name", "")
    c = e["competitions"][0]
    t = {x["homeAway"]: x for x in c["competitors"]}
    if "home" not in t or "away" not in t:
        return None
    try:
        s = [int(t["home"]["score"]), int(t["away"]["score"])]
    except (KeyError, TypeError, ValueError):
        return None
    if "FULL_TIME" in name:
        return s
    if "AET" not in name and "PEN" not in name:
        return None
    ids = [t["home"]["id"], t["away"]["id"]]
    allg, reg = [0, 0], [0, 0]
    for d in c.get("details", []):
        if not d.get("scoringPlay") or d.get("shootout") or (d.get("team") or {}).get("id") not in ids:
            continue
        try:
            m = int(d["clock"]["displayValue"].split("'")[0])
        except (KeyError, ValueError):
            return None
        i = ids.index(d["team"]["id"])
        allg[i] += 1
        reg[i] += m <= 90
    return reg if allg == s else None


def events(d):
    """Matchs d'un tableau ESPN au format commun."""
    out = []
    for e in d.get("events", []):
        c = e["competitions"][0]
        t = {x["homeAway"]: x for x in c["competitors"]}
        if "home" not in t or "away" not in t:
            continue
        st = e.get("status", {}).get("type", {})
        out.append(dict(id=e["id"], date=e["date"], home=t["home"]["team"]["displayName"], away=t["away"]["team"]["displayName"],
                        hg=int(t["home"].get("score") or 0), ag=int(t["away"].get("score") or 0),
                        hlogo=t["home"]["team"].get("logo"), alogo=t["away"]["team"].get("logo"),
                        state=st.get("state"), neutral=bool(c.get("neutralSite")), done=bool(st.get("completed")), s90=score90(e), name=st.get("name", "")))
    return out


def teams(slug):
    """Equipes d'un championnat avec leur logo."""
    with urllib.request.urlopen(urllib.request.Request(f"{BASE}{slug}/teams", headers=UA), timeout=30) as r:
        j = json.load(r)
    out = []
    for t in j["sports"][0]["leagues"][0]["teams"]:
        t = t["team"]
        logo = (t.get("logos") or [{}])[0].get("href")
        if logo:
            out.append(dict(names=[t.get("displayName", ""), t.get("shortDisplayName", ""), t.get("name", "")], logo=logo))
    return out


ALIAS = {"FC Koln": "FC Cologne", "FC Copenhagen": "F.C. København", "HamKam": "Hamarkameratene", "Sp Lisbon": "Sporting CP", "Sp Braga": "Braga",
         "Ath Bilbao": "Athletic Club", "Ath Madrid": "Atlético Madrid", "La Coruna": "Deportivo La Coruña", "Los Angeles FC": "LAFC", "Los Angeles Galaxy": "LA Galaxy",
         "Univ. Craiova": "Universitatea Craiova", "Atletico-MG": "Atlético-MG", "Aarhus": "AGF", "Man City": "Manchester City", "Man United": "Manchester United",
         "Nott'm Forest": "Nottingham Forest", "Wolves": "Wolverhampton Wanderers", "Paris SG": "Paris Saint-Germain", "Ein Frankfurt": "Eintracht Frankfurt",
         "M'gladbach": "Borussia Mönchengladbach", "Sociedad": "Real Sociedad", "Betis": "Real Betis", "Espanol": "Espanyol", "Vallecano": "Rayo Vallecano"}


def logo_for(name, roster):
    q = ALIAS.get(name, name)
    flat = lambda x: unicodedata.normalize("NFKD", x).encode("ascii", "ignore").decode().lower().strip()
    for t in roster:
        if any(n and flat(n) == flat(q) for n in t["names"]):
            return t["logo"]
    best, bs = None, 0.0
    for t in roster:
        sc = max(sim(q, n) for n in t["names"] if n) if any(t["names"]) else 0
        if sc > bs:
            best, bs = t, sc
    return best["logo"] if best and bs >= .7 else None
