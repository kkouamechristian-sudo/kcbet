"""Force des clubs du monde entier : attaque et defense estimees sur tous les resultats ESPN (championnats et coupes).
Les coupes relient les divisions et les pays entre eux. Sert aux matchs sans cote, surtout les coupes."""
import json, os
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import numpy as np
from scipy.optimize import minimize
import espn

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(os.path.dirname(HERE), "site", "data", "clubs.json")
MONTHS = 24
HALF = 240        # demi-vie des resultats, en jours
PEN_T, PEN_G = 6.0, .5  # retrait des equipes vers leur division, et des divisions vers la moyenne


def rows_of(slug, events):
    out = []
    for e in events:
        s = espn.score90(e)
        if s:
            t = {x["homeAway"]: x["id"] for x in e["competitions"][0]["competitors"]}
            out.append([e["date"][:10], slug, int(t["home"]), int(t["away"]), s[0], s[1]])
    return out


def months(now, n=MONTHS):
    y, m, out = now.year, now.month, []
    for _ in range(n):
        out.append(f"{y}{m:02d}")
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    return out[::-1]


def update(slugs, now, path=CACHE):
    """Resultats des 24 derniers mois. Seuls le mois en cours, le precedent et les mois absents sont relus."""
    old = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            old = json.load(f)
    M = months(now)
    jobs = [(s, m) for s in slugs for m in M if m in M[-2:] or f"{s}|{m}" not in old]

    def one(j):
        try:
            return j, rows_of(j[0], espn.month(*j)["events"])
        except Exception:
            return j, None

    keep = {k: v for k, v in old.items() if k.split("|")[1] in M}
    with ThreadPoolExecutor(12) as ex:
        for (s, m), r in ex.map(one, jobs):
            if r is not None:
                keep[f"{s}|{m}"] = [[x[0], *x[2:]] for x in r]
    t = path + ".tmp"
    with open(t, "w", encoding="utf-8") as f:
        json.dump(keep, f, separators=(",", ":"), sort_keys=True)
    os.replace(t, path)
    print("resultats de clubs", sum(map(len, keep.values())), "lectures", len(jobs))
    return keep


def flat(store):
    return sorted([x[0], k.split("|")[0], *x[1:]] for k, v in store.items() for x in v)


def is_league(s):
    return s.rsplit(".", 1)[-1].isdigit() or s.startswith("usa.usl.")


class Strength:
    def __init__(self, rows, today, half=HALF, pt=PEN_T, pg=PEN_G):
        t0 = date.fromisoformat(today)
        rows = [r for r in rows if r[0] < today]
        lg = {}
        for d, s, h, a, *_ in rows:  # derniere division jouee ; a defaut, pays de la coupe
            for t in (h, a):
                if is_league(s):
                    lg[t] = s
                else:
                    lg.setdefault(t, s.split(".")[0] + ".x")
        T = {t: i for i, t in enumerate(sorted(lg))}
        G = {g: i for i, g in enumerate(sorted(set(lg.values())))}
        tg = np.array([G[lg[t]] for t in sorted(lg)])
        h = np.array([T[r[2]] for r in rows]); a = np.array([T[r[3]] for r in rows])
        gh = np.minimum(np.array([r[4] for r in rows], float), 6); ga = np.minimum(np.array([r[5] for r in rows], float), 6)
        w = .5 ** (np.array([(t0 - date.fromisoformat(r[0])).days for r in rows]) / half)
        n, g = len(T), len(G)

        def unpack(x):
            ta, td, GA, GD = x[2:2 + n], x[2 + n:2 + 2 * n], x[2 + 2 * n:2 + 2 * n + g], x[2 + 2 * n + g:]
            return ta, td, GA, GD, ta + GA[tg], td + GD[tg]

        def f(x):
            ta, td, GA, GD, A, D = unpack(x)
            lh = np.exp(np.clip(x[0] + x[1] + A[h] - D[a], -4, 2.5)); la = np.exp(np.clip(x[0] - x[1] + A[a] - D[h], -4, 2.5))
            eh, ea = w * (lh - gh), w * (la - ga)
            v = (w * (lh - gh * np.log(lh) + la - ga * np.log(la))).sum() + pt / 2 * ((ta ** 2).sum() + (td ** 2).sum()) + pg / 2 * ((GA ** 2).sum() + (GD ** 2).sum())
            dA = np.bincount(h, eh, n) + np.bincount(a, ea, n)
            dD = -np.bincount(a, eh, n) - np.bincount(h, ea, n)
            return v, np.concatenate([[eh.sum() + ea.sum(), eh.sum() - ea.sum()], dA + pt * ta, dD + pt * td,
                                      np.bincount(tg, dA, g) + pg * GA, np.bincount(tg, dD, g) + pg * GD])
        x0 = np.zeros(2 + 2 * n + 2 * g); x0[0], x0[1] = .28, .1
        r = minimize(f, x0, jac=True, method="L-BFGS-B", options=dict(maxiter=400, maxfun=500))
        *_, self.A, self.D = unpack(r.x)
        self.mu, self.home, self.T, self.w = r.x[0], r.x[1], T, np.bincount(h, w, n) + np.bincount(a, w, n)
        self.x = r.x

    def lam(self, h, a, neutral=False, min_w=1.5):
        """Buts attendus, ou None si une equipe a trop peu de resultats recents."""
        i, j = self.T.get(int(h)), self.T.get(int(a))
        if i is None or j is None or min(self.w[i], self.w[j]) < min_w:
            return None
        H = 0 if neutral else self.home
        return [float(np.exp(np.clip(v, -2.3, 1.6))) for v in (self.mu + H + self.A[i] - self.D[j], self.mu - H + self.A[j] - self.D[i])]
