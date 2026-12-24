"""
Finds the coordinates of Azerbaijan's cities, districts, towns and villages in Wikidata, whose data is public domain:
  https://www.wikidata.org/wiki/Wikidata:Licensing (Creative Commons CC0 1.0: no conditions, no credit needed)

Every saved point is a Wikidata coordinate, with the item it comes from. Three more sources are only compared with,
and nothing of them is saved: GeoNames (CC BY 4.0), district outlines of geoBoundaries (AZE ADM2, CC BY-SA 3.0) and
the country outline of Natural Earth (public domain).

Usage, from apps/web, with an empty folder for the downloads:
  python3 scripts/import-wikidata-points.py --download FOLDER
  python3 scripts/import-wikidata-points.py FOLDER          writes prisma/data/place-points.json
  python3 scripts/import-wikidata-points.py --sql           prints the UPDATEs of the *_place_points migration

A place gets a point only when all of this holds; otherwise it stays without one and is listed as unresolved:
  1. Wikidata has one place with that name in that district. Names are compared without Azerbaijani letters, spaces
     and hyphens. Another spelling, or a place Wikidata puts in another district, counts only when GeoNames has the
     official name within CONFIRM_KM of the same point.
  2. The point is in the district (within DISTRICT_KM: the outlines are simplified) and in Azerbaijan.
  3. GeoNames does not put the same name of the same district more than CONFLICT_KM away.
  4. The name is official for one place of the district only (a town goes before a village of its name), and no other
     place has the very same point.
"""
import collections, csv, difflib, io, json, math, re, sys, time, unicodedata, urllib.parse, urllib.request, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "prisma/data/place-points.json"
DISTRICT_KM, COUNTRY_KM, CONFIRM_KM, CONFLICT_KM, SAME_PLACE_KM = 5, 3, 3, 5, 3

# Read by a person where the rules above cannot decide. Each is still a Wikidata point and passes check 2
CHOSEN = {
    "Horadiz şəhəri": ("Q2658391", "the town, not the village of the same name"),
    "Göygöl şəhəri": ("Q1026631", "the town, not the settlement at the lake"),
    "Siyəzən şəhəri": ("Q1017683", "the town, not the village of the same name"),
    "Şabran şəhəri": ("Q387994", "the district's item: the town's own point is 5 km outside the town"),
    "Zəngilan şəhəri": ("Q122068625", "a mosque in the town: the town's own point is 4 km outside the town"),
}
# The main place of a district, where it is not called "<district> şəhəri"
MAIN_PLACE = {"absheron": "Xırdalan şəhəri", "kengerli": "Qıvraq qəsəbəsi", "sederek": "Heydərabad qəsəbəsi"}

OUTLINES = {
    "Khachmaz": "xachmaz", "Shabran": "shabran", "Siazan": "siyezen", "Khizi": "xizi", "Qusar": "qusar", "Quba": "quba", "Absheron": "absheron",
    "Sumqayit": "sumqayit", "Baku": "baki", "Gobustan": "qobustan", "Shamakhi": "shamaxi", "Qabala": "qebele", "Ismailli": "ismayilli",
    "Agsu": "agsu", "Hajigabul": "haciqabul", "Shirvan": "shirvan", "Oghuz": "oguz", "Ganja": "gence", "Shusha": "shusha", "Khankendi": "xankendi",
    "Yevlakh": "yevlax", "Naftalan": "naftalan", "Shaki": "sheki", "Salyan": "salyan", "Sabirabad": "sabirabad", "Lankaran": "lenkeran",
    "Neftchala": "neftchala", "Mingachevir": "mingechevir", "Qakh": "qax", "Zaqatala": "zaqatala", "Balakan": "balaken", "Masally": "masalli",
    "Astara": "astara", "Lerik": "lerik", "Yardymli": "yardimli", "Jalilabad": "celilabad", "Bilasuvar": "bilesuvar", "Saatly": "saatli",
    "Agdash": "agdash", "Goychay": "goychay", "Ujar": "ucar", "Kurdamir": "kurdemir", "Zardab": "zerdab", "Imishli": "imishli", "Barda": "berde",
    "Aghjabadi": "agcabedi", "Beylagan": "beyleqan", "Samukh": "samux", "Goranboy": "goranboy", "Tartar": "terter", "Kalbajar": "kelbecer",
    "Agdam": "agdam", "Goygol": "goygol", "Shamkir": "shemkir", "Dashkasan": "dashkesen", "Gadabay": "gedebey", "Tovuz": "tovuz",
    "Agstafa": "agstafa", "Qazakh": "qazax", "Lachin": "lachin", "Khojaly": "xocali", "Khojavend": "xocavend", "Fuzuli": "fuzuli",
    "Jabrayil": "cebrayil", "Qubadli": "qubadli", "Zangilan": "zengilan", "Ordubad": "ordubad", "Julfa": "culfa", "Shahbuz": "shahbuz",
    "Nakhchivan": "naxchivan", "Babek": "babek", "Kangarli": "kengerli", "Sharur": "sherur", "Sadarak": "sederek",
}
# Made in 2023 from parts of these; the outlines are older
AGDERE_FROM = ["terter", "kelbecer", "agdam", "xocali"]

IN_AZ = "?item wdt:P17 wd:Q227 ."
# As written: Wikidata's own order starts from every settlement in the world and runs out of time
IN_ORDER = 'hint:Query hint:optimizer "None" .'
LABELS = 'OPTIONAL { ?item rdfs:label ?name FILTER(lang(?name) = "az") }'
# Kept even when they no longer exist, as the mosque: the point is still in the town
CHOSEN_ITEMS = ", ".join(f"wd:{item}" for item, _ in CHOSEN.values())
QUERIES = {
    "districts": f"SELECT ?item ?name WHERE {{ VALUES ?kind {{ wd:Q13417250 wd:Q56557664 }} ?item wdt:P31 ?kind . {IN_AZ} {LABELS} }}",
    "places": f"SELECT DISTINCT ?item ?name ?point ?in ?in2 WHERE {{ {IN_ORDER} {IN_AZ} ?item wdt:P625 ?point ; wdt:P31 ?kind . ?kind wdt:P279* wd:Q486972 . "
    f"OPTIONAL {{ ?item wdt:P131 ?in . OPTIONAL {{ ?in wdt:P131 ?in2 }} }} {LABELS} FILTER NOT EXISTS {{ ?item wdt:P576 [] }} }}",
    "anything": f"SELECT DISTINCT ?item ?name ?point WHERE {{ {IN_AZ} ?item wdt:P625 ?point . {LABELS} FILTER(?item IN ({CHOSEN_ITEMS}) || NOT EXISTS {{ ?item wdt:P576 [] }}) }}",
    "aliases": f'SELECT DISTINCT ?item ?name WHERE {{ {IN_AZ} ?item wdt:P625 [] ; skos:altLabel ?name FILTER(lang(?name) = "az") }}',
}
PAUSE_SECONDS = 180
AGENT = {"User-Agent": "place-points-import/1.0"}


def download(folder):
    get = lambda url, **headers: urllib.request.urlopen(urllib.request.Request(url, headers={**AGENT, **headers}), timeout=180).read()
    for name, query in QUERIES.items():
        if (folder / f"{name}.csv").exists():  # from an earlier try: Wikidata refuses queries for a while when it is busy
            continue
        time.sleep(PAUSE_SECONDS)
        (folder / f"{name}.csv").write_bytes(get("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": query}), Accept="text/csv"))
    (folder / "geonames.txt").write_bytes(zipfile.ZipFile(io.BytesIO(get("https://download.geonames.org/export/dump/AZ.zip"))).read("AZ.txt"))
    outlines = json.loads(get("https://www.geoboundaries.org/api/current/gbOpen/AZE/ADM2/"))["gjDownloadURL"]
    (folder / "districts.geojson").write_bytes(get(outlines))
    (folder / "countries.geojson").write_bytes(get("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson"))


# ---- Names

def fold(text):
    text = text.replace("İ", "i").replace("I", "ı").lower()
    text = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", text.replace("ə", "e").replace("ı", "i").replace("№", "").replace("nli", "li"))


def bare(name):
    """'Car (Zaqatala)', 'Car kəndi' -> 'car'"""
    name = re.sub(r"\s*\(.*?\)|_\(.*?\)|,.*$", "", name).strip()
    return fold(re.sub(r"\s+(kəndi|qəsəbəsi|şəhəri|rayonu|kənd|qəsəbə|şəhər)$", "", name))


# ---- Geometry; points are (latitude, longitude)

def km(a, b):
    r = math.radians
    h = math.sin(r(b[0] - a[0]) / 2) ** 2 + math.cos(r(a[0])) * math.cos(r(b[0])) * math.sin(r(b[1] - a[1]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def polygons(feature):
    shape = feature["geometry"]
    return [shape["coordinates"]] if shape["type"] == "Polygon" else shape["coordinates"]


def km_outside(point, shapes):
    """0 inside one of the polygons, else the distance to the nearest edge."""
    y, x = point
    scale, nearest = math.cos(math.radians(y)), math.inf
    for shape in shapes:
        inside = False
        for ring in shape:
            for (x1, y1, *_), (x2, y2, *_) in zip(ring, ring[1:]):
                if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                    inside = not inside
                ax, ay, dx, dy = (x1 - x) * scale, y1 - y, (x2 - x1) * scale, y2 - y1
                t = max(0, min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) if dx or dy else 0
                nearest = min(nearest, math.hypot(ax + t * dx, ay + t * dy))
        if inside:
            return 0
    return nearest * 111.2


# ---- Matching

def read(folder, name):
    with open(folder / f"{name}.csv", encoding="utf-8") as file:
        for row in csv.DictReader(file):
            yield {key: value.rsplit("/", 1)[-1] if key in ("item", "in", "in2") else value for key, value in row.items()}


def load_items(folder, name, aliases):
    items = {}
    for row in read(folder, name):
        point = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", row["point"])
        if not point:
            continue
        item = items.setdefault(row["item"], {"points": set(), "in": set(), "name": bare(row["name"]), "aliases": aliases[row["item"]]})
        item["points"].add((float(point[2]), float(point[1])))
        item["in"] |= {row.get("in"), row.get("in2")}
    return items


def build(folder):
    districts = json.loads((ROOT / "prisma/data/az-regions.json").read_text(encoding="utf-8"))["districts"]
    outlines = collections.defaultdict(list)
    for feature in json.loads((folder / "districts.geojson").read_text(encoding="utf-8"))["features"]:
        outlines[OUTLINES[feature["properties"]["shapeName"].rsplit(" ", 1)[0]]] += polygons(feature)
    outlines["agdere"] = [shape for slug in AGDERE_FROM for shape in outlines[slug]]
    country = next(polygons(f) for f in json.loads((folder / "countries.geojson").read_text(encoding="utf-8"))["features"] if f["properties"]["ADM0_A3"] == "AZE")

    aliases = collections.defaultdict(set)
    for row in read(folder, "aliases"):
        aliases[row["item"]].add(bare(row["name"]))
    ids = collections.defaultdict(set)
    for row in read(folder, "districts"):
        ids[bare(row["name"])].add(row["item"])
    district_ids = set().union(*ids.values())
    places, anything = load_items(folder, "places", aliases), load_items(folder, "anything", aliases)

    geonames = collections.defaultdict(set)
    for line in (folder / "geonames.txt").read_text(encoding="utf-8").splitlines():
        c = line.split("\t")
        if c[6] == "P" and c[7] not in ("PPLH", "PPLQ"):  # not places that no longer exist
            for name in [c[1], *c[3].split(",")]:
                geonames[bare(name)].add((float(c[4]), float(c[5])))

    missing = [name for name, (item, _) in CHOSEN.items() if item not in anything]
    if missing:
        sys.exit(f"Not in the download, though chosen by hand: {', '.join(missing)}")

    matched, unresolved = {}, []
    for district in districts:
        slug, own_ids, shapes = district["slug"], ids[bare(district["name"])], outlines[district["slug"]]
        names = collections.Counter(bare(l["name"]) for l in district["locations"] if l["kind"] != "baku_rayon")
        here = {q: i for q, i in places.items() if i["in"] & own_ids and q not in district_ids}
        in_district = lambda point: km_outside(point, shapes) <= DISTRICT_KM and km_outside(point, country) <= COUNTRY_KM

        def match(place):
            name, kind = bare(place["name"]), place["kind"]
            if place["name"] in CHOSEN:
                candidates = {q: i for q, i in anything.items() if q == CHOSEN[place["name"]][0]}
            elif kind == "city":  # the city itself, not the district around it
                candidates = {q: i for q, i in places.items() if q in own_ids and i["name"] == name}
                own = [q for q in candidates if not any(r["item"] == q and "rayon" in r["name"] for r in read(folder, "districts"))]
                candidates = {q: candidates[q] for q in own}
            elif kind == "baku_rayon":
                full = {r["item"] for r in read(folder, "anything") if r["name"] == place["name"]}
                candidates = {q: i for q, i in anything.items() if q in full}
            elif names[name] > 1 and kind != "town":
                return None, "two places of the district have this name"
            else:
                candidates = {q: i for q, i in here.items() if name == i["name"]} or {q: i for q, i in here.items() if name in i["aliases"]}

            known = [p for p in geonames[name] if km_outside(p, shapes) <= DISTRICT_KM]
            confirmed = lambda point: any(km(point, p) <= CONFIRM_KM for p in known)
            if not candidates and kind not in ("city", "baku_rayon"):
                # The same name put in another district, or another spelling in this one: only with GeoNames
                named = {q: i for q, i in anything.items() if q not in district_ids and name == i["name"]}
                spelled = {q: i for q, i in here.items() if not names[i["name"]] and difflib.SequenceMatcher(None, name, i["name"]).ratio() >= 0.75}
                for others in (named, spelled):
                    candidates = candidates or {q: i for q, i in others.items() if any(confirmed(p) for p in i["points"])}
            if not candidates:
                return None, "not found in Wikidata"

            options = sorted((q, p) for q, i in candidates.items() for p in i["points"] if in_district(p))
            if not options:
                return None, "Wikidata's point is outside the district"
            if any(km(a[1], b[1]) > SAME_PLACE_KM for a in options for b in options):
                return None, "Wikidata has several points"
            if place["name"] not in CHOSEN and known and kind not in ("city", "baku_rayon") and min(km(options[0][1], p) for p in known) > CONFLICT_KM:
                return None, "GeoNames has another point"
            return options[0], None

        for place in district["locations"]:
            matched[place["code"]], reason = match(place)
            if reason:
                unresolved.append([slug, place["name"], reason])

    # Baku's own districts may share the point of the settlement they are named after
    shared = collections.Counter(matched[l["code"]][1] for d in districts for l in d["locations"] if matched[l["code"]] and l["kind"] != "baku_rayon")
    found = {}
    for district in districts:
        for place in district["locations"]:
            point = matched[place["code"]]
            if point and shared[point[1]] > 1:
                unresolved.append([district["slug"], place["name"], "another place has the same point"])
            elif point:
                found[place["code"]] = [round(point[1][0], 4), round(point[1][1], 4), point[0]]

    centres = {}
    for district in districts:
        main = MAIN_PLACE.get(district["slug"], f"{district['name']} şəhəri")
        centres[district["slug"]] = found[next(l["code"] for l in district["locations"] if l["name"] == main)]
    return centres, found, unresolved


def write(folder):
    centres, found, unresolved = build(folder)
    as_lines = lambda entries: "{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in entries.items()) + "\n }"
    head = {
        "source": "Wikidata (https://www.wikidata.org), coordinate location (P625) of the item named with each point",
        "licence": "CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/)",
        "madeBy": "scripts/import-wikidata-points.py; do not edit by hand",
        "chosenByHand": {name: {"item": item, "why": why} for name, (item, why) in CHOSEN.items()},
    }
    OUTPUT.write_text(
        json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n "districts": ' + as_lines(centres) + ',\n "places": ' + as_lines(found)
        + ',\n "unresolved": [\n' + ",\n".join(f"  {json.dumps(u, ensure_ascii=False)}" for u in unresolved) + "\n ]\n}\n",
        encoding="utf-8",
    )
    print(f"{len(centres)} districts, {len(found)} places with a point, {len(unresolved)} without")
    print(collections.Counter(reason for *_, reason in unresolved).most_common())


def sql():
    data = json.loads(OUTPUT.read_text(encoding="utf-8"))
    for table, column, entries in (("District", "slug", data["districts"]), ("Location", "code", data["places"])):
        rows = ",\n".join(f"  ('{key}', {latitude}, {longitude})" for key, (latitude, longitude, _) in entries.items())
        print(f'UPDATE "{table}" p SET "latitude" = v."latitude", "longitude" = v."longitude"\nFROM (VALUES\n{rows}\n) AS v("key", "latitude", "longitude")\nWHERE p."{column}" = v."key";\n')


if __name__ == "__main__":
    if sys.argv[1] == "--sql":
        sql()
    elif sys.argv[1] == "--download":
        download(Path(sys.argv[2]))
    else:
        write(Path(sys.argv[1]))
