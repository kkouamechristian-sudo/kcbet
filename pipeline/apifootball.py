"""Programme mondial d'hier, d'aujourd'hui et de demain chez API-Football (offre gratuite), pour les championnats et coupes absents d'ESPN.
La cle vient de la variable d'environnement API_FOOTBALL_KEY (secret GitHub). Sans cle, cette source est simplement ignoree.
Trois lectures par mise a jour, donc une douzaine par jour sur les 100 gratuites."""
import json, os, re, time, urllib.parse, urllib.request
from datetime import datetime, timedelta
import espn

URL = "https://v3.football.api-sports.io/fixtures?"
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


def read(now):
    """(matchs bruts, etat de la source). L'etat est publie pour savoir si la source marche ; il ne contient jamais la cle."""
    key = os.environ.get("API_FOOTBALL_KEY", "").strip()
    if not key:
        return [], "cle absente"
    out, notes = [], []
    for k in (-1, 0, 1):
        day = (now + timedelta(days=k)).strftime("%Y-%m-%d")
        try:
            req = urllib.request.Request(URL + urllib.parse.urlencode(dict(date=day)), headers={"x-apisports-key": key})
            with urllib.request.urlopen(req, timeout=40) as r:
                j = json.load(r)
            if j.get("errors"):
                notes.append(f"{day} : " + str(j["errors"]).replace(key, "***")[:160])
            out += j.get("response") or []
        except Exception as e:
            notes.append(f"{day} : {type(e).__name__}")
        time.sleep(1)
    return out, "; ".join(notes) or "ok"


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
        g = x["goals"]
        out.append(dict(lg=f"A_{lg['id']}", league=NOMS.get(lg["name"], lg["name"]), country=PAYS.get(lg["country"], lg["country"].replace("-", " ")), cen=lg["country"].replace("-", " "), cup=bool(CUP.search(lg["name"])),
                        ko=ko.isoformat(), date=ko.strftime("%d/%m/%Y"), home=h, away=a, logos=[t["home"].get("logo"), t["away"].get("logo")], tbc=st == "TBD",
                        st="post" if st in FIN else "off" if st in OFF else "pre" if st in ("NS", "TBD") else "in", hs=g["home"], as_=g["away"]))
    return out
