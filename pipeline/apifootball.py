"""Programme mondial d'hier, d'aujourd'hui et de demain chez API-Football (offre gratuite), pour les championnats et coupes absents d'ESPN.
La cle vient de la variable d'environnement API_FOOTBALL_KEY (secret GitHub). Sans cle, cette source est simplement ignoree.
L'offre gratuite donne 100 lectures par jour et 10 par minute, seulement pour hier, aujourd'hui et demain. Elles servent dans cet ordre :
programme du jour, cotes d'un bookmaker par page, cotes match par match, puis moyennes de buts des equipes sans cote. Le reste est garde pour le direct (direct.py)."""
import json, os, re, time, urllib.parse, urllib.request
from datetime import datetime, timedelta
from statistics import median
import numpy as np
import cups, espn, paris

URL = "https://v3.football.api-sports.io/"
BOOK = 8           # Bet365, le plus couvert par page
LIVE_HOURS = (9, 23)  # heures UTC du direct, trois lectures par heure
RUNS = (6, 12, 18, 23)
LEFT = None        # lectures restantes aujourd'hui, donnees par l'API
SKIP = re.compile(r"\bu-?(1\d|2[0-3])\b|women|femin|féminin|frauen|femenin|youth|junior|reserve|primavera|\bw\b|premier league 2|development", re.I)
CUP = re.compile(r"cup|copa|coupe|coppa|pokal|ta[cç]a|beker|trophy|shield|kup|champions league|confederation|libertadores|sudamericana", re.I)
PAYS = {"Algeria": "Algérie", "Angola": "Angola", "Argentina": "Argentine", "Australia": "Australie", "Austria": "Autriche", "Belgium": "Belgique", "Benin": "Bénin", "Brazil": "Brésil",
        "Bulgaria": "Bulgarie", "Burkina-Faso": "Burkina Faso", "Cameroon": "Cameroun", "Chile": "Chili", "China": "Chine", "Colombia": "Colombie", "Congo-DR": "RD Congo", "Congo": "Congo",
        "Croatia": "Croatie", "Cyprus": "Chypre", "Czech-Republic": "Tchéquie", "Denmark": "Danemark", "Egypt": "Égypte", "England": "Angleterre", "Ethiopia": "Éthiopie", "Finland": "Finlande",
        "France": "France", "Gabon": "Gabon", "Gambia": "Gambie", "Germany": "Allemagne", "Ghana": "Ghana", "Greece": "Grèce", "Guinea": "Guinée", "Hungary": "Hongrie", "India": "Inde",
        "Indonesia": "Indonésie", "Iran": "Iran", "Iraq": "Irak", "Ireland": "Irlande", "Israel": "Israël", "Italy": "Italie", "Ivory-Coast": "Côte d'Ivoire", "Japan": "Japon", "Jordan": "Jordanie",
        "Kenya": "Kenya", "Kuwait": "Koweït", "Libya": "Libye", "Malaysia": "Malaisie", "Mali": "Mali", "Malta": "Malte", "Mexico": "Mexique", "Morocco": "Maroc", "Netherlands": "Pays-Bas",
        "Nigeria": "Nigeria", "Northern-Ireland": "Irlande du Nord", "Norway": "Norvège", "Oman": "Oman", "Poland": "Pologne", "Portugal": "Portugal", "Qatar": "Qatar", "Romania": "Roumanie",
        "Russia": "Russie", "Rwanda": "Rwanda", "Saudi-Arabia": "Arabie saoudite", "Scotland": "Écosse", "Senegal": "Sénégal", "Serbia": "Serbie", "Slovakia": "Slovaquie", "Slovenia": "Slovénie",
        "South-Africa": "Afrique du Sud", "South-Korea": "Corée du Sud", "Spain": "Espagne", "Sudan": "Soudan", "Sweden": "Suède", "Switzerland": "Suisse", "Tanzania": "Tanzanie", "Thailand": "Thaïlande",
        "Togo": "Togo", "Tunisia": "Tunisie", "Turkey": "Turquie", "UAE": "Émirats arabes unis", "Uganda": "Ouganda", "Ukraine": "Ukraine", "USA": "États-Unis", "Vietnam": "Viêt Nam", "Wales": "Pays de Galles",
        "Zambia": "Zambie", "Zimbabwe": "Zimbabwe", "World": "Monde",
        "Albania": "Albanie", "Azerbaijan": "Azerbaïdjan", "United-Arab-Emirates": "Émirats arabes unis", "Syria": "Syrie", "Lebanon": "Liban", "Jamaica": "Jamaïque", "Burundi": "Burundi", "Armenia": "Arménie",
        "Georgia": "Géorgie", "Bahrain": "Bahreïn", "Palestine": "Palestine", "Mauritania": "Mauritanie", "Bosnia": "Bosnie", "Macedonia": "Macédoine du Nord", "Montenegro": "Monténégro", "Uzbekistan": "Ouzbékistan"}
NOMS = {"Friendlies Clubs": "Matchs amicaux de clubs", "Cup": "Coupe", "Super Cup": "Supercoupe", "State Cup": "Coupe", "Emir Cup": "Coupe de l'Émir", "Emperor Cup": "Coupe de l'Empereur", "Türkiye Kupası": "Coupe de Turquie"}
FIN, OFF = ("FT", "AET", "PEN"), ("PST", "CANC", "ABD", "AWD", "WO")


def call(path, **q):
    """(reponse, nombre de pages, erreur). Attend entre deux lectures pour rester sous 10 par minute."""
    global LEFT
    key = os.environ.get("API_FOOTBALL_KEY", "").strip()
    try:
        req = urllib.request.Request(URL + path + "?" + urllib.parse.urlencode(q), headers={"x-apisports-key": key})
        with urllib.request.urlopen(req, timeout=40) as r:
            j, left = json.load(r), r.headers.get("x-ratelimit-requests-remaining")
        LEFT = int(left) if left and left.isdigit() else LEFT
        err = str(j["errors"]).replace(key, "***")[:160] if j.get("errors") else None
        return j.get("response") or [], (j.get("paging") or {}).get("total") or 1, err
    except Exception as e:
        return [], 1, type(e).__name__
    finally:
        time.sleep(6.5)


def read(now):
    """(matchs bruts, etat de la source). L'etat est publie pour savoir si la source marche ; il ne contient jamais la cle."""
    if not os.environ.get("API_FOOTBALL_KEY", "").strip():
        return [], "cle absente"
    out, notes = [], []
    for k in (-1, 0, 1) if now.hour < 12 else (0, 1):
        day = (now + timedelta(days=k)).strftime("%Y-%m-%d")
        r, _, err = call("fixtures", date=day)
        out += r
        if err:
            notes.append(f"{day} : {err}")
    return out, "; ".join(notes) or "ok"


def reserve(now):
    """Lectures a garder pour le direct et les mises a jour suivantes de la journee."""
    return 3 * max(0, LIVE_HOURS[1] - max(now.hour, LIVE_HOURS[0])) + 5 * sum(h > now.hour for h in RUNS)


def odds_of(x):
    """Cotes 1 X 2 et plus/moins 2,5 : mediane des bookmakers de la reponse."""
    a, t = [], []
    for b in x.get("bookmakers") or []:
        for m in b["bets"]:
            v = {str(o["value"]): float(o["odd"]) for o in m["values"]}
            if m["id"] == 1 and all(v.get(k, 0) > 1 for k in ("Home", "Draw", "Away")):
                a.append([v["Home"], v["Draw"], v["Away"]])
            if m["id"] == 5 and v.get("Over 2.5", 0) > 1 and v.get("Under 2.5", 0) > 1:
                t.append([v["Over 2.5"], v["Under 2.5"]])
    if not a:
        return None
    return dict(o=[median(c) for c in zip(*a)], ou=[median(c) for c in zip(*t)] if t else None, n=len(a), at=x["update"])


def goals(t):
    """Matchs joues, buts marques et encaisses par match dans la saison en cours."""
    lg = t.get("league") or {}
    n = ((lg.get("fixtures") or {}).get("played") or {}).get("total") or 0
    g = lg.get("goals") or {}
    f, c = (((g.get(k) or {}).get("total") or {}).get("total") for k in ("for", "against"))
    return [n, f / n, c / n, (lg.get("form") or "")[-5:]] if n >= 4 and f is not None and c is not None else None


def from_goals(h, a):
    """Buts attendus tires des moyennes de la saison, ramenees vers la moyenne quand peu de matchs sont joues."""
    g = (h[1] + h[2] + a[1] + a[2] + 4 * 1.2) / 8
    sh = lambda v, n: (v * n + g * 8) / (n + 8) / g
    return [min(4.5, max(.15, g * 1.14 * sh(h[1], h[0]) * sh(a[2], a[0]))), min(4.5, max(.15, g * .86 * sh(a[1], a[0]) * sh(h[2], h[0])))]


def fill(rows, store, now):
    """Complete la memoire des cotes et des moyennes, dans la limite des lectures gratuites."""
    today = now.date()
    for k in ("cotes", "buts", "vide", "sans"):
        store.setdefault(k, {})
    old = (now - timedelta(days=3)).isoformat()
    store["cotes"] = {k: v for k, v in store["cotes"].items() if v["at"] > old}
    store["vide"] = {k: v for k, v in store["vide"].items() if v > (now - timedelta(hours=10)).isoformat()}
    store["buts"] = {k: v for k, v in store["buts"].items() if v[-1] > (now - timedelta(days=10)).isoformat()}
    ids = {str(x["af"]): x for x in rows}
    seen = any(k in ids and ids[k]["ko"][:10] == today.isoformat() for k in store["cotes"])
    for d in ([today] if now.hour < 18 or not seen else []) + ([today + timedelta(days=1)] if now.hour >= 12 else []):
        page, last = 1, 1
        while page <= min(last, 3):  # l'offre gratuite s'arrete a la page 3
            r, last, err = call("odds", date=d.isoformat(), bookmaker=BOOK, page=page)
            if err:
                print("cotes par page :", err)
                break
            for x in r:
                o, i = odds_of(x), str(x["fixture"]["id"])
                if o and i in ids and o["at"] <= ids[i]["ko"]:
                    store["cotes"][i] = o
            page += 1
    AFR = {"Algérie", "Angola", "Bénin", "Burkina Faso", "Cameroun", "RD Congo", "Congo", "Égypte", "Éthiopie", "Gabon", "Ghana", "Guinée", "Côte d'Ivoire", "Mali", "Maroc", "Nigeria", "Rwanda", "Sénégal", "Afrique du Sud", "Tanzanie", "Togo", "Tunisie", "Ouganda", "Zambie", "Kenya", "Libye"}
    want = [x for x in rows if x["st"] == "pre" and datetime.fromisoformat(x["ko"]) > now and str(x["af"]) not in store["cotes"]]
    want.sort(key=lambda x: (not x["cup"] and x["country"] not in AFR, x["ko"]))
    for x in want:
        i, (h, a) = str(x["af"]), [f"{x['lg']}|{t}" for t in x["tid"]]
        if LEFT is None or LEFT <= reserve(now) + 2:
            break
        if h in store["buts"] and a in store["buts"] or i in store["vide"]:
            continue
        if store["sans"].get(x["lg"], 0) < 2:  # competition ou des cotes existent peut-etre
            r, _, err = call("odds", fixture=x["af"])
            o = odds_of(r[0]) if r else None
            if o:
                store["cotes"][i] = o
                store["sans"].pop(x["lg"], None)
                continue
            if not err:
                store["sans"][x["lg"]] = store["sans"].get(x["lg"], 0) + 1
        r, _, err = call("predictions", fixture=x["af"])
        got = [goals(r[0]["teams"][k]) for k in ("home", "away")] if r else [None, None]
        for k, g in zip((h, a), got):
            if g:
                store["buts"][k] = g + [now.isoformat()]
        if not all(got) and not err:
            store["vide"][i] = now.isoformat()
    return store


def predict(x, store):
    """Match complet avec pronostic, ou None sans cote ni moyenne. Le pronostic n'utilise que des donnees d'avant le coup d'envoi."""
    c = store["cotes"].get(str(x["af"]))
    H, A = [store["buts"].get(f"{x['lg']}|{t}") for t in x["tid"]]
    ko = datetime.fromisoformat(x["ko"])
    st = lambda g: dict(form=g[3], gp=g[0], gf=round(g[1], 2), ga=round(g[2], 2)) if g else None
    f = dict(x, top=False, pri=0, time=ko.strftime("%H:%M"), espn=None, cc=None, signal=None, thin=False, stats=dict(h=st(H), a=st(A)) if H or A else None, rho=cups.RHO)
    if c:
        o, ou = c["o"], c["ou"]
        inv = [1 / v for v in o]
        if not 1 < sum(inv) < 1.35:  # marge impossible : cotes suspectes
            return None
        pm = [v / sum(inv) for v in inv]
        lh, la = cups.fit(pm, 2.5, (1 / ou[0]) / (1 / ou[0] + 1 / ou[1]) if ou else None)
        f.update(far=False, odds=o, max=o, nb=c["n"], market=pm, model=pm, ao25=ou and ou[0], au25=ou and ou[1], ou=[2.5, *ou] if ou else None,
                 sure=paris.sure(lh, la, cups.RHO, x["home"], x["away"], odds=o, ou=ou))
    elif H and A and x["st"] == "pre":
        lh, la = from_goals(H, A)
        M = paris.matrix(lh, la, cups.RHO)
        pm = [float(np.tril(M, -1).sum()), float(np.trace(M)), float(np.triu(M, 1).sum())]
        f.update(far=True, est=True, moy=True, odds=None, max=None, market=pm, model=pm, ao25=None, au25=None, ou=None, sure=paris.sure(lh, la, cups.RHO, x["home"], x["away"]))
    else:
        return None
    M = paris.matrix(lh, la, cups.RHO)
    i, j = np.unravel_index(M.argmax(), M.shape)
    P = paris.probs(lh, la, cups.RHO, x["home"], x["away"])
    f.update(lam=[lh, la], xg=[lh, la], o25=P["O2.5"][1], btts=P["BTTS"][1], score=f"{i}-{j}")
    return f


def state(x):
    st, g = x["fixture"]["status"]["short"], x["goals"]
    return dict(st="post" if st in FIN else "off" if st in OFF else "pre" if st in ("NS", "TBD") else "in", hs=g["home"], as_=g["away"])


def final90(raw):
    """Score a 90 minutes de chaque match termine, par numero de match."""
    return {x["fixture"]["id"]: (x["score"]["fulltime"]["home"], x["score"]["fulltime"]["away"], x["fixture"]["status"]["short"]) for x in raw
            if x["fixture"]["status"]["short"] in FIN and x["score"]["fulltime"]["home"] is not None}


def same(f, home, away, ko, amical=False):
    """Meme rencontre : deux noms proches et meme heure a 90 minutes pres."""
    if abs((datetime.fromisoformat(f["ko"]) - ko).total_seconds()) > 5400:
        return False
    a, b = espn.sim(f["home"], home), espn.sim(f["away"], away)
    if amical and f["lg"] == "E_club.friendly" and max(a, b) >= .75:  # un club ne joue pas deux amicaux a la meme heure
        return True
    return min(a, b) >= .5 and a + b >= 1.3 or max(a, b) >= .95 and min(a, b) >= .3


def extras(raw, known, today):
    """Matchs d'aujourd'hui et de demain que les autres sources n'ont pas."""
    out, seen = [], set()
    for x in raw:
        lg, fx, t = x["league"], x["fixture"], x["teams"]
        ko = datetime.fromisoformat(fx["date"].replace("Z", "+00:00"))
        h, a, st = t["home"]["name"], t["away"]["name"], fx["status"]["short"]
        if fx["id"] in seen or ko.date() < today or any(SKIP.search(n) for n in (lg["name"], h, a)) or any(same(f, h, a, ko, "Friendlies" in lg["name"]) for f in known):
            continue
        seen.add(fx["id"])
        out.append(dict(af=fx["id"], tid=[t["home"]["id"], t["away"]["id"]], lg=f"A_{lg['id']}", league=NOMS.get(lg["name"], lg["name"]), country=PAYS.get(lg["country"], lg["country"].replace("-", " ")), cen=lg["country"].replace("-", " "), cup=bool(CUP.search(lg["name"])),
                        ko=ko.isoformat(), date=ko.strftime("%d/%m/%Y"), home=h, away=a, logos=[t["home"].get("logo"), t["away"].get("logo")], tbc=st == "TBD", **state(x)))
    return out
