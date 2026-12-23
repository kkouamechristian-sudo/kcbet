"""Tous les championnats et coupes de clubs disponibles chez ESPN, en complement de football-data.
Avec cotes : probabilites du marche. Sans cotes : prevision tiree du classement actuel (buts marques et encaisses)."""
import glob, json, os, re, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import numpy as np
import clubs, cups, espn, paris

COUNTRY = {"arg": "Argentine", "aus": "Australie", "aut": "Autriche", "bel": "Belgique", "bol": "Bolivie", "bra": "Brésil", "chi": "Chili", "chn": "Chine",
           "col": "Colombie", "crc": "Costa Rica", "cyp": "Chypre", "cze": "Tchéquie", "den": "Danemark", "ecu": "Équateur", "eng": "Angleterre", "esp": "Espagne",
           "fra": "France", "ger": "Allemagne", "gha": "Ghana", "gre": "Grèce", "gua": "Guatemala", "hon": "Honduras", "ind": "Inde", "irl": "Irlande",
           "isr": "Israël", "ita": "Italie", "jpn": "Japon", "ken": "Kenya", "ksa": "Arabie saoudite", "mex": "Mexique", "ned": "Pays-Bas", "nga": "Nigeria",
           "nir": "Irlande du Nord", "nor": "Norvège", "par": "Paraguay", "per": "Pérou", "por": "Portugal", "rou": "Roumanie", "rsa": "Afrique du Sud",
           "rus": "Russie", "sco": "Écosse", "slv": "Salvador", "sui": "Suisse", "swe": "Suède", "tur": "Turquie", "uga": "Ouganda", "uru": "Uruguay",
           "usa": "États-Unis", "ven": "Venezuela", "wal": "Pays de Galles", "zam": "Zambie",
           "club": "Monde", "caf": "Afrique", "conmebol": "Amérique du Sud", "concacaf": "Amérique du Nord", "afc": "Asie"}
CONTINENTAL = {"caf.champions", "caf.confed", "conmebol.libertadores", "conmebol.sudamericana", "conmebol.recopa", "concacaf.champions", "concacaf.champions_cup",
               "afc.champions", "afc.cup"}
EXTRA = ["club.friendly", "cze.1", "isr.1", "cyp.1", "nga.1", "gha.1", "ken.1", "zam.1", "uga.1", "rsa.2", "sui.1", "sui.2", "aut.2", "tur.2", "rou.1", "irl.1", "wal.1",
         "nir.1", "ksa.1", "den.1", "pol.1"]
SKIP = re.compile(r"(^|\.)w\.|\.w$|wchampions|nwsl|femenil|femenina|womens|_w_|u1\d|u2\d|ncaa|olymp|fifa\.friendly|shebelieves|pinatar|arnold|emirates|gamper|reina|relegation|ply\.rel|_qual|nonfifa")
OFF = ("STATUS_POSTPONED", "STATUS_CANCELED", "STATUS_ABANDONED")
DAYS, CUP_DAYS = 14, 45  # horizon des championnats, et des coupes dont les tours sont espaces
# competition -> nom affiche ; priorite 3 : grandes coupes, montrees en premier
NAMES = {"club.friendly": "Matchs amicaux de clubs", "eng.fa": "FA Cup", "eng.league_cup": "Coupe de la Ligue", "eng.trophy": "EFL Trophy", "esp.copa_del_rey": "Copa del Rey", "esp.super_cup": "Supercoupe d'Espagne",
         "fra.coupe_de_france": "Coupe de France", "fra.super_cup": "Trophée des champions", "ger.dfb_pokal": "Coupe d'Allemagne", "ger.super_cup": "Supercoupe d'Allemagne",
         "ita.coppa_italia": "Coupe d'Italie", "ita.super_cup": "Supercoupe d'Italie", "por.taca.portugal": "Coupe du Portugal", "ned.cup": "Coupe des Pays-Bas",
         "sco.tennents": "Coupe d'Écosse", "sco.cis": "Coupe de la Ligue écossaise", "sco.challenge": "Challenge Cup", "ksa.kings.cup": "Coupe du Roi",
         "caf.champions": "Ligue des champions CAF", "caf.confed": "Coupe de la Confédération CAF", "afc.champions": "Ligue des champions AFC", "afc.cup": "Ligue des champions AFC 2",
         "conmebol.libertadores": "Copa Libertadores", "conmebol.sudamericana": "Copa Sudamericana", "conmebol.recopa": "Recopa Sudamericana",
         "concacaf.champions": "Coupe des champions CONCACAF", "arg.copa": "Coupe d'Argentine", "bra.copa_do_brazil": "Coupe du Brésil", "bra.supercopa_do_brazil": "Supercoupe du Brésil"}
MAJOR = {"eng.fa", "eng.league_cup", "esp.copa_del_rey", "esp.super_cup", "fra.coupe_de_france", "fra.super_cup", "ger.dfb_pokal", "ger.super_cup",
         "ita.coppa_italia", "ita.super_cup", "caf.champions", "caf.confed"}
LOST = []  # matchs sans estimation possible : affiches quand meme, sans pronostic
TBD = re.compile(r"\b(winner|loser|tbd|tbc)\b", re.I)


def is_cup(s):
    return s != "club.friendly" and not clubs.is_league(s) and not s.startswith("bra.camp.")


def ahead(now, days=CUP_DAYS):
    """Mois a lire pour couvrir les prochains jours."""
    return sorted({(now + timedelta(days=k)).strftime("%Y%m") for k in range(-1, days + 1)})


def catalogue():
    try:
        with urllib.request.urlopen(urllib.request.Request("https://sports.core.api.espn.com/v2/sports/soccer/leagues?limit=1000", headers=espn.UA), timeout=40) as r:
            items = json.load(r)["items"]
        slugs = [re.search(r"/leagues/([^?]+)", it["$ref"]).group(1) for it in items]
    except Exception:
        slugs = []
    out = []
    for s in sorted(set(slugs + EXTRA)):
        if s.startswith(("uefa.", "fifa.", "global.")) or s in cups.SLUGS or SKIP.search(s):
            continue
        if s.split(".")[0] in COUNTRY and (s in CONTINENTAL or not s.split(".")[0] in ("caf", "conmebol", "concacaf", "afc")):
            out.append(s)
    return out


def collect(tmp, now):
    """Telecharge les matchs des prochains jours et les classements, en parallele."""
    slugs = catalogue()
    jobs = [(s, d) for s in slugs for d in ([(now + timedelta(days=k)).strftime("%Y%m%d") for k in range(DAYS + 1)] if s == "club.friendly" else ahead(now))]

    def day(job):
        s, d = job
        try:
            j = espn.month(s, d)
            if j.get("events"):
                with open(os.path.join(tmp, f"ESP_{s}_{d}.json"), "w", encoding="utf-8") as f:
                    json.dump(j, f)
                return s
        except Exception:
            pass
        return None

    with ThreadPoolExecutor(12) as ex:
        active = {s for s in ex.map(day, jobs) if s}

    def standings(s):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"https://site.api.espn.com/apis/v2/sports/soccer/{s}/standings", headers=espn.UA), timeout=30) as r:
                with open(os.path.join(tmp, f"STD_{s}.json"), "wb") as f:
                    f.write(r.read())
        except Exception:
            pass

    with ThreadPoolExecutor(8) as ex:
        list(ex.map(standings, active | set(cups.SLUGS)))
    print("championnats ESPN", len(slugs), "avec matchs", len(active))
    return slugs


def table(tmp, s):
    """Buts marques et encaisses par match pour chaque equipe du classement."""
    p = os.path.join(tmp, f"STD_{s}.json")
    if not os.path.exists(p):
        return {}
    with open(p, encoding="utf-8") as f:
        j = json.load(f)
    groups = j.get("children") or [j]
    out = {}
    for g in groups:
        for e in (g.get("standings") or {}).get("entries", []):
            st = {x.get("name"): x.get("value") for x in e.get("stats", [])}
            gp = st.get("gamesPlayed") or 0
            if gp >= 1:
                out[e["team"]["displayName"]] = (st.get("pointsFor", 0) / gp, st.get("pointsAgainst", 0) / gp, gp, st.get("rank"), st.get("points"), len(g["standings"]["entries"]))
    return out


def info(raw, s):
    lg = (raw.get("leagues") or [{}])[0]
    return COUNTRY.get(s.split(".")[0], ""), NAMES.get(s) or lg.get("name") or s


def plain(b, state, t):
    """Ligne d'un match sans pronostic."""
    n = lambda x: int(x.get("score") or 0) if state != "pre" else None
    return dict({k: b[k] for k in ("lg", "league", "country", "cup", "pri", "espn", "ko", "date", "home", "away", "logos", "tbc")}, st=state, hs=n(t["home"]), as_=n(t["away"]))


def fixtures(tmp, today, existing, fd_slugs, force=None):
    """existing : matchs deja fournis par football-data ; fd_slugs : slug ESPN -> code football-data."""
    out, seen, tabs, lost = [], set(), {}, {}
    for path in sorted(glob.glob(os.path.join(tmp, "ESP_*.json"))):
        s = os.path.basename(path)[4:].rsplit("_", 1)[0]
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
        pays, nom = info(raw, s)
        for e in raw.get("events", []):
            if e["id"] in seen or e.get("status", {}).get("type", {}).get("state") not in ("pre", "in", "post"):
                continue
            state = e["status"]["type"]["state"]
            if state != "pre" and (e["date"][:10] != today.isoformat() or e["status"]["type"].get("name") in OFF):
                continue  # commence ou termine : garde seulement les matchs du jour
            c = e["competitions"][0]
            t = {x["homeAway"]: x for x in c["competitors"]}
            if "home" not in t or "away" not in t:
                continue
            seen.add(e["id"])
            ko = datetime.fromisoformat(e["date"].replace("Z", "+00:00"))
            cup = is_cup(s)
            if not today <= ko.date() <= today + timedelta(days=CUP_DAYS if cup else DAYS):
                continue
            home, away = t["home"]["team"]["displayName"], t["away"]["team"]["displayName"]
            if TBD.search(home) or TBD.search(away):
                continue
            code = fd_slugs.get(s)
            if code and any(x["lg"] == code and espn.same_match(x["home"], x["away"], home, away)[0] for x in existing):
                continue
            lg = code or f"E_{s}"
            od = (c.get("odds") or [None])[0] or {}
            if s not in tabs:
                tabs[s] = table(tmp, s)

            def st(side, name):
                r = tabs[s].get(name)
                form = (t[side].get("form") or "")[-5:]
                if not r and not form:
                    return None
                d = dict(form=form)
                if r:
                    d.update(gp=int(r[2]), gf=round(r[0], 2), ga=round(r[1], 2), rank=int(r[3]) if r[3] else None, pts=int(r[4]) if r[4] is not None else None, n=r[5])
                return d
            ml = od.get("moneyline") or {}
            o = [cups.pick(ml.get("home")), cups.pick(ml.get("draw")) or cups.dec((od.get("drawOdds") or {}).get("moneyLine")), cups.pick(ml.get("away"))]
            base = dict(lg=lg, league=nom if not code else None, country=pays, top=False, cup=cup, pri=3 if s in MAJOR else 0, tbc=c.get("timeValid") is False, espn=e["id"], ko=ko.isoformat(), date=ko.strftime("%d/%m/%Y"),
                        time=ko.strftime("%H:%M"), home=home, away=away, cc=None, signal=None, thin=False, stats=dict(h=st("home", home), a=st("away", away)), logos=[t["home"]["team"].get("logo"), t["away"]["team"].get("logo")])
            if state == "pre" and all(x and x > 1 for x in o):
                inv = [1 / x for x in o]
                pm = [x / sum(inv) for x in inv]
                line = od.get("overUnder")
                tot = od.get("total") or {}
                ov, un = cups.pick(tot.get("over")), cups.pick(tot.get("under"))
                pover = (1 / ov) / (1 / ov + 1 / un) if ov and un and line else None
                lh, la = cups.fit(pm, float(line) if line else 2.5, pover)
                is25 = line in (2.5, "2.5")
                base.update(far=False, odds=o, max=o, open=cups.opening(ml), market=pm, model=pm, ao25=ov if is25 else None, au25=un if is25 else None,
                            ou=[float(line), ov, un] if pover is not None else None, sure=paris.sure(lh, la, cups.RHO, home, away, odds=o, ou=(ov, un) if is25 else None))
            else:
                club = force and force.lam(t["home"]["id"], t["away"]["id"], bool(c.get("neutralSite")))
                if club:
                    lh, la = club
                    base["club"] = True
                else:
                    T = {k: v for k, v in tabs[s].items() if v[2] >= 3}
                    if home not in T or away not in T or cup:
                        lost[nom] = lost.get(nom, 0) + 1
                        LOST.append(plain(base, state, t))
                        continue
                    g = np.mean([v[0] for v in T.values()]) or 1.3
                    sh = lambda v, n: (v * n + g * 5) / (n + 5)  # retrait vers la moyenne quand peu de matchs
                    ah, dh = sh(T[home][0], T[home][2]) / g, sh(T[home][1], T[home][2]) / g
                    aa, da = sh(T[away][0], T[away][2]) / g, sh(T[away][1], T[away][2]) / g
                    lh, la = g * 1.12 * ah * da, g * 0.88 * aa * dh
                M = paris.matrix(lh, la, cups.RHO)
                pm = [float(np.tril(M, -1).sum()), float(np.trace(M)), float(np.triu(M, 1).sum())]
                base.update(far=True, est=True, odds=None, max=None, market=pm, model=pm, ao25=None, au25=None, ou=None,
                            sure=paris.sure(lh, la, cups.RHO, home, away))
            M = paris.matrix(lh, la, cups.RHO)
            i, j = np.unravel_index(M.argmax(), M.shape)
            P = paris.probs(lh, la, cups.RHO, home, away)
            base.update(lam=[lh, la], rho=cups.RHO, xg=[lh, la], o25=P["O2.5"][1], btts=P["BTTS"][1], score=f"{i}-{j}")
            out.append(base)
    print("sans estimation possible", lost)
    return out
