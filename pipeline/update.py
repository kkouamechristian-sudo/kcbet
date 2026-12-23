"""Mise a jour de kcbet : telecharge les donnees, calcule, tient le registre public, ecrit site/data/app.json.
Le registre fige chaque pronostic avant le coup d'envoi ; il n'est jamais modifie ensuite, sauf pour ajouter le resultat.
Derniere ligne : STATUS=UPDATED. Toute erreur s'arrete sans ecraser les donnees en ligne.
Usage : python pipeline/update.py
"""
import email.utils, glob, json, os, re, shutil, subprocess, sys, tempfile, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import leagues as L
import apifootball, clubs, cups, espn, espnleagues, intl, paris
NY = ZoneInfo("America/New_York")
INTL_CSV = "https://raw.githubusercontent.com/martj42/international_results/master/results.csv"

HERE = os.path.dirname(os.path.abspath(__file__))
SITE_DATA = os.path.join(os.path.dirname(HERE), "site", "data")
STATE = os.path.join(SITE_DATA, "etat.json")
REG = os.path.join(SITE_DATA, "registre.json")
APP = os.path.join(SITE_DATA, "app.json")
ODDS = os.path.join(SITE_DATA, "cotes.json")
AF = os.path.join(SITE_DATA, "petits.json")
BASE = "https://www.football-data.co.uk/"
CAL = "https://raw.githubusercontent.com/openfootball/football.json/master"
UA = {"User-Agent": "Mozilla/5.0"}
LONDON = ZoneInfo("Europe/London")


def get(url, dest=None):
    req = urllib.request.Request(url, headers=UA, method="GET" if dest else "HEAD")
    with urllib.request.urlopen(req, timeout=40) as r:
        lm = r.headers.get("Last-Modified", "")
        if dest:
            body = r.read()
            if not body.lstrip(b"\xef\xbb\xbf").startswith((b"Div,", b"Country,")):
                raise ValueError("contenu inattendu : " + url)
            with open(dest, "wb") as f:
                f.write(body)
    return lm


def code(y):
    return f"{y % 100:02d}{(y + 1) % 100:02d}"


def fetch_json(url, dest):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
        body = r.read()
    json.loads(body)
    with open(dest, "wb") as f:
        f.write(body)


def marks_for(start):
    urls = [BASE + "fixtures.csv", BASE + "new_league_fixtures.csv"] + [BASE + f"mmz4281/{code(start)}/{l}.csv" for l in L.TOP5]
    marks = {u: get(u) for u in urls}
    for u in [BASE + f"mmz4281/{code(start)}/{l}.csv" for l in L.MAIN if l not in L.TOP5] + [BASE + f"new/{c}.csv" for c in L.NEW]:
        try:
            marks[u] = get(u)
        except urllib.error.URLError:
            marks[u] = "absent"
    return marks


pdate = L.pdate


def rnd(o):
    if isinstance(o, float):
        return round(o, 4)
    if isinstance(o, dict):
        return {k: rnd(v) for k, v in o.items()}
    if isinstance(o, list):
        return [rnd(v) for v in o]
    return o


def load_json(path, default):
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return default


def save_json(path, data):
    t = path + ".tmp"
    with open(t, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(t, path)


def mid(f):
    return re.sub(r"[^A-Za-z0-9]", "", f"{f['date']}{f['home']}{f['away']}")


def stamp(fixtures):
    """Identifiant et heure universelle ; football-data donne l'heure de Londres."""
    for f in fixtures:
        f["id"] = mid(f)
        if not (f.get("espn") or f.get("af")):
            hh, mm = (f["time"] or "12:00").split(":")[:2]
            f["ko"] = pdate(f["date"]).replace(hour=int(hh), minute=int(mm), tzinfo=LONDON).astimezone(timezone.utc).isoformat()


def register(reg, fixtures, now):
    known = {r["id"] for r in reg}
    added = 0
    for f in fixtures:
        ko = datetime.fromisoformat(f["ko"])
        if f["far"] or f["id"] in known or ko <= now or ko - now > timedelta(days=15):  # trop tot : cote encore fragile
            continue
        if any(r["lg"] == f["lg"] and r["date"] == f["date"] and espn.same_match(r["home"], r["away"], f["home"], f["away"])[0] for r in reg):
            continue  # meme match deja enregistre sous un autre nom d'equipe
        i = max(range(3), key=lambda k: f["market"][k])
        reg.append(dict(id=f["id"], lg=f["lg"], league=f["league"], country=f["country"], date=f["date"], ko=f["ko"], home=f["home"], away=f["away"],
                        created=now.isoformat(), big=f["market"][i] >= .73,
                        pick=dict(i=i, label=[f["home"], "Nul", f["away"]][i], p=f["market"][i], odds=f["odds"][i],
                                  best=(f.get("max") or f["odds"])[i]), lam=f.get("lam"),
                        signal=f["signal"], sure=f.get("sure"), dc=f["model"], result=None, void=False, **({"af": f["af"]} if f.get("af") else {})))
        added += 1
    return added


def settle(reg, data, now):
    rows = {}
    for path in glob.glob(os.path.join(data, "*.csv")):
        name = os.path.basename(path)[:-4]
        if "_" not in name or name.startswith(("fixtures", "new_league")):
            continue
        lg = name.split("_", 1)[1]
        for r in L.rows_of(path):
            d = pdate(r.get("Date", ""))
            h, a = r.get("HomeTeam") or r.get("Home"), r.get("AwayTeam") or r.get("Away")
            g1, g2 = r.get("FTHG", r.get("HG")), r.get("FTAG", r.get("AG"))
            if d and h and a and g1 not in ("", None) and g2 not in ("", None):
                rows[(lg, d.date(), h, a)] = (int(float(g1)), int(float(g2)))
    n = 0
    for x in reg:
        if x["result"] or x["void"]:
            continue
        s = rows.get((x["lg"], pdate(x["date"]).date(), x["home"], x["away"]))
        if s:
            apply(x, s[0], s[1], "football-data")
            n += 1
    return n


def apply(x, hg, ag, src):
    res = 0 if hg > ag else 2 if ag > hg else 1
    win = {"1": res == 0, "X": res == 1, "2": res == 2, "Plus de 2,5 buts": hg + ag > 2, "Moins de 2,5 buts": hg + ag < 3}
    sure = x.get("sure")
    x["result"] = dict(hg=hg, ag=ag, src=src, pick=res == x["pick"]["i"], signal=win[x["signal"]["label"]] if x["signal"] else None,
                       sure=paris.wins(sure["code"], hg, ag) if sure else None)


def logos(fixtures, reg):
    """Logo de chaque equipe affichee, lu chez ESPN ; une equipe sans correspondance garde ses initiales."""
    out, rosters = {}, {}
    for f in fixtures:
        if f.get("logos"):
            for n, u in zip((f["home"], f["away"]), f.get("logos") or []):
                if u:
                    out[n] = u
    teams_by_lg = {}
    for x in list(fixtures) + list(reg):
        if not x.get("intl") and x["lg"] in L.ESPN:
            teams_by_lg.setdefault(x["lg"], set()).update((x["home"], x["away"]))
    for lg, names in teams_by_lg.items():
        slug = L.ESPN[lg]
        if slug not in rosters:
            try:
                rosters[slug] = espn.teams(slug)
            except Exception:
                rosters[slug] = []
        for n in names:
            if n not in out:
                u = espn.logo_for(n, rosters[slug])
                if u:
                    out[n] = u
    print("logos", len(out))
    return out


def odds_history(fixtures, now):
    """Garde chaque releve de cotes 1 X 2 des matchs a venir ; la cote d'ouverture ESPN sert de premier point."""
    hist = load_json(ODDS, {})
    live = set()
    for f in fixtures:
        if not f.get("odds") or not f.get("id"):
            continue
        live.add(f["id"])
        h = hist.setdefault(f["id"], [])
        if not h and f.get("open") and [round(x, 2) for x in f["open"]] != [round(x, 2) for x in f["odds"]]:
            h.append(["open"] + [round(x, 2) for x in f["open"]])
        pt = [now.strftime("%Y-%m-%dT%H:%MZ")] + [round(x, 2) for x in f["odds"]]
        if not h or h[-1][1:] != pt[1:]:
            h.append(pt)
        del h[:-40]
        f["hist"] = h
    keep = {}
    for k, h in hist.items():
        last = h[-1][0] if h else ""
        if k in live or (last[:2] == "20" and now - datetime.fromisoformat(last.replace("Z", "+00:00")) < timedelta(days=3)):
            keep[k] = h
    save_json(ODDS, keep)


def settle_espn(reg, now):
    """Scores finaux ESPN pour les matchs termines que la source principale n'a pas encore publies."""
    cache, n = {}, 0
    for x in reg:
        if x["result"] or (x["lg"] not in L.ESPN and not x["lg"].startswith("E_")):
            continue
        ko = datetime.fromisoformat(x["ko"])
        if x["void"] and now - ko > timedelta(days=45):
            continue  # un match annule a tort est repris si son score a 90 minutes existe
        if now - ko < timedelta(hours=2, minutes=30):
            continue
        slug, best, bs = L.ESPN.get(x["lg"]) or x["lg"][2:], None, 0
        for day in {ko.astimezone(NY).strftime("%Y%m%d"), ko.strftime("%Y%m%d")}:
            if (slug, day) not in cache:
                try:
                    cache[(slug, day)] = espn.events(espn.scoreboard(slug, day))
                except Exception:
                    cache[(slug, day)] = []
            for e in cache[(slug, day)]:
                ok, sc = espn.same_match(x["home"], x["away"], e["home"], e["away"])
                close = abs((datetime.fromisoformat(e["date"].replace("Z", "+00:00")) - ko).total_seconds()) < 12 * 3600
                if ok and close and e["s90"] and sc > bs:
                    best, bs = e, sc
        if best:
            apply(x, *best["s90"], "espn")
            x["void"] = False
            if best["s90"] != [best["hg"], best["ag"]] or "FULL_TIME" not in best["name"]:
                x["result"]["et"] = True  # prolongation ou tirs au but : seul le score a 90 minutes compte
            n += 1
        elif now - ko > timedelta(days=14):
            x["void"] = True  # match reporte ou annule : exclu des comptes, reste visible
    return n


def settle_api(reg, raw):
    """Scores a 90 minutes des petits championnats, lus chez API-Football."""
    fin, n = apifootball.final90(raw), 0
    for x in reg:
        r = fin.get(x.get("af"))
        if r and not x["result"]:
            apply(x, r[0], r[1], "api-football")
            x["void"] = False
            if r[2] != "FT":
                x["result"]["et"] = True
            n += 1
    return n


def stat(rows):
    if not rows:
        return dict(n=0)
    pnl = [(o - 1) if w else -1.0 for o, w in rows]
    return dict(n=len(rows), wins=sum(w for _, w in rows), hit=sum(w for _, w in rows) / len(rows),
                avg_odds=sum(o for o, _ in rows) / len(rows), roi=sum(pnl) / len(rows))


def stats(reg):
    done = [x for x in reg if x["result"]]
    out = dict(pick=stat([(x["pick"]["odds"], x["result"]["pick"]) for x in done]),
               signal=stat([(x["signal"]["odds"], x["result"]["signal"]) for x in done if x["signal"]]),
               big=stat([(x["pick"]["odds"], x["result"]["pick"]) for x in done if x["big"]]), leagues=[])
    out["since"] = min((x["created"] for x in reg), default=None)
    bb = [x for x in done if x["pick"].get("best")]
    out["pick_best"] = stat([(x["pick"]["best"], x["result"]["pick"]) for x in bb])
    out["pick_same"] = stat([(x["pick"]["odds"], x["result"]["pick"]) for x in bb])
    su = [x for x in done if x.get("sure") and x["result"].get("sure") is not None]
    out["sure"] = dict(stat([(x["sure"]["odds"] or 1 / x["sure"]["p"], x["result"]["sure"]) for x in su]), expected=sum(x["sure"]["p"] for x in su) / len(su) if su else None)
    for lg in sorted({x["league"] for x in done}):
        out["leagues"].append(dict(league=lg, **stat([(x["pick"]["odds"], x["result"]["pick"]) for x in done if x["league"] == lg])))
    return out


def main():
    now = datetime.now(timezone.utc)
    start = now.year if now.month >= 8 else now.year - 1
    try:
        marks = marks_for(start)
    except Exception:
        if now.month not in (8, 9):
            raise
        start -= 1  # debut de saison : nouveaux fichiers pas encore publies
        marks = marks_for(start)
    # Toujours recalculer : coupes, cotes et scores viennent d'ESPN et changent meme sans nouveau fichier football-data.
    tmp = tempfile.mkdtemp(prefix="kcbet_")
    try:
        seasons = [code(start - 2), code(start - 1), code(start)]
        fetched = get(BASE + "fixtures.csv", os.path.join(tmp, "fixtures.csv"))
        get(BASE + "new_league_fixtures.csv", os.path.join(tmp, "new_league_fixtures.csv"))
        for s in seasons:
            for l in L.MAIN:
                try:
                    get(BASE + f"mmz4281/{s}/{l}.csv", os.path.join(tmp, f"{s}_{l}.csv"))
                except (urllib.error.URLError, ValueError):
                    if l in L.TOP5:
                        raise
        for c in L.NEW:
            try:
                get(BASE + f"new/{c}.csv", os.path.join(tmp, f"NEW_{c}.csv"))
            except (urllib.error.URLError, ValueError):
                print("indisponible", c)
        for lg, (annee, nom) in L.CALENDARS.items():
            dossier = str(now.year) if annee else f"{start}-{(start + 1) % 100:02d}"
            try:
                fetch_json(f"{CAL}/{dossier}/{nom}.json", os.path.join(tmp, f"CAL_{lg}.json"))
            except (urllib.error.URLError, ValueError):
                print("calendrier indisponible", lg)
        try:
            with urllib.request.urlopen(urllib.request.Request(INTL_CSV, headers=UA), timeout=60) as r, open(os.path.join(tmp, "intl_results.csv"), "wb") as f:
                f.write(r.read())
            for slug in list(intl.COMPS) + list(cups.SLUGS):
                for day in espnleagues.ahead(now):
                    try:
                        with open(os.path.join(tmp, f"{'INTL' if slug in intl.COMPS else 'CUP'}_{slug}_{day}.json"), "w", encoding="utf-8") as f:
                            json.dump(espn.month(slug, day), f)
                    except Exception:
                        pass
        except (urllib.error.URLError, OSError) as e:
            print("selections indisponibles", e)
        slugs = espnleagues.collect(tmp, now)
        if slugs:
            clubs.update([s for s in slugs if s != "club.friendly"] + list(cups.SLUGS), now)
        iso = email.utils.parsedate_to_datetime(fetched).isoformat() if fetched else now.isoformat()
        out = os.path.join(tmp, "model.json")
        subprocess.run([sys.executable, os.path.join(HERE, "model.py"), tmp, out, iso, ",".join(seasons)],
                       check=True, timeout=1500)
        with open(out, encoding="utf-8") as f:
            d = json.load(f)
        if d["n_pred"] < 2000 or d["metrics"]["test"]["n"] < 1:
            raise RuntimeError("donnees insuffisantes, mise a jour annulee")
        stamp(d["fixtures"])
        # Un match deja commence garde le pronostic calcule avant le coup d'envoi, et reste affiche jusqu'a la fin de la journee.
        key = lambda f: f.get("espn") or mid(f)
        begun = {key(f): f for f in load_json(APP, {}).get("fixtures", []) if f.get("ko") and now.date().isoformat() <= f["ko"][:10] and datetime.fromisoformat(f["ko"]) <= now}
        d["fixtures"] = [f for f in d["fixtures"] if key(f) not in begun] + list(begun.values())
        d["fixtures"].sort(key=lambda f: (pdate(f["date"]), f["time"]))
        raw, d["af"] = apifootball.read(now)
        now_state = {x["fixture"]["id"]: apifootball.state(x) for x in raw}
        for f in d["fixtures"]:
            f.update(now_state.get(f.get("af"), {}))
        for x in d["autres"]:
            if x["league"] is None:
                x["country"], x["league"] = L.info(x["lg"])
        small = apifootball.extras(raw, d["fixtures"] + d["autres"], now.date())
        store = load_json(AF, {})
        if small:
            store = apifootball.fill(small, store, now)
            save_json(AF, rnd(store))
        for x in small:
            f = apifootball.predict(x, store)
            (d["fixtures"] if f else d["autres"]).append(f or x)
        stamp(d["fixtures"])
        d["fixtures"].sort(key=lambda f: (pdate(f["date"]), f["time"]))
        print("petits championnats", len(small), "avec cotes", sum(bool(f.get("af") and f["odds"]) for f in d["fixtures"]), "avec moyennes", sum(bool(f.get("moy")) for f in d["fixtures"]), "lectures restantes", apifootball.LEFT)
        reg = load_json(REG, [])
        added = register(reg, d["fixtures"], now)
        settled = settle(reg, tmp, now) + settle_espn(reg, now) + settle_api(reg, raw)
        d["autres"].sort(key=lambda x: x["ko"])
        print("API-Football :", d["af"], len(raw), "lus ; matchs sans pronostic", len(d["autres"]))
        d["logos"] = logos(d["fixtures"], reg)
        odds_history(d["fixtures"], now)
        d["generated"] = now.isoformat()
        d["registre"] = sorted(reg, key=lambda x: x["ko"], reverse=True)[:600]
        d["suivi"] = stats(reg)
        os.makedirs(SITE_DATA, exist_ok=True)
        save_json(REG, rnd(reg))
        save_json(APP, rnd(d))
        save_json(STATE, dict(marks=marks, at=now.isoformat()))
        print(f"{len(d['fixtures'])} matchs, {added} pronostics ajoutes, {settled} resultats, dernier resultat {d['last_result']}.")
        print("STATUS=UPDATED")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


main()
