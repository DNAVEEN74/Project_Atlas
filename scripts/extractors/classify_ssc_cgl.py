#!/usr/bin/env python3
"""Classify and audit local SSC CGL extraction results, without publishing them."""

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

from PIL import Image

from verify_ssc_cgl import DEFAULT_ASSETS, DEFAULT_OUTPUT, PROJECT, compare_text, write_json

QUANT = (
    ("Data Interpretation", "Tables and charts", "data_interpretation", r"pie chart|bar graph|line graph|following table|given table|table (?:below|shows)|histogram|frequency distribution|data (?:given|shown|in the)|graph (?:given|below|shows)|following graph|graph carefully|given graph|bar chart"),
    ("Data Interpretation", "Measures of central tendency", "statistics", r"\bmedian\b|\bmode of\b|standard deviation|mean deviation|arithmetic mean"),
    ("Arithmetic", "Boats and streams", "boat_stream", r"upstream|downstream|still water"),
    ("Arithmetic", "Pipes and cisterns", "pipes_cistern", r"cistern|(?=.*\bpipes?\b)(?=.*tank)|inlet|outlet pipe"),
    ("Arithmetic", "Compound interest", "compound_interest", r"compound interest|compounded|rate of compound"),
    ("Arithmetic", "Simple interest", "simple_interest", r"simple interest|per annum simple"),
    ("Arithmetic", "Profit, loss and discount", "profit_loss", r"profit|selling price|marked price|cost price|discount|transaction|shopkeeper|article for|gain of|loss of|sells? (?:an|a|the|it)\b"),
    ("Arithmetic", "Mixtures and alligation", "mixture_alligation", r"mixture|alligation|solution (?:of|containing)|mix(?:ed|ing|es) .* (?:milk|sugar|water)|milk and water|milk to water"),
    ("Arithmetic", "Partnership", "partnership", r"partners? (?:in|start)|partnership|invest(?:ed)? .* in (?:a|the) business|share of (?:the |total )?profit"),
    ("Arithmetic", "Time and work", "time_work", r"finish .*work|complete .*work|complete .*task|working (?:alone|together|separately)|(?:work|job|task) (?:in|can|is completed|will)|days to (?:complete|finish)|working efficiency|(?:men|women|workers) .* (?:days|work)|time taken to (?:finish|complete)"),
    ("Arithmetic", "Speed, time and distance", "speed_distance_time", r"\bspeed\b|km\s*(?:/|per)\s*h|travell?ed|travell?ing|circular track|\btrain\b|\bcycl(?:es|ed|ist|ing)\b|(?:covers?|covered) .* (?:km|distance)|reaches? .* (?:minutes?|hours?)"),
    ("Trigonometry", "Heights and distances", "height_distance", r"angle of (?:elevation|depression)|casts? a shadow|height of (?:a|the) tower"),
    ("Trigonometry", "Ratios and identities", "trigonometry", r"\b(?:sin|cos|tan|cot|cosec|sec)\s*[A-ZθΘ0-9(]|trigonometr|\b(?:sine|cosine|tangent) of"),
    ("Geometry", "Coordinate geometry", "coordinate_geometry", r"coordinate axes|coordinates? of|slope of|x.axis|y.axis"),
    ("Mensuration", "Volume and surface area", "mensuration_3d", r"cubic|\bvolume\b|\bcuboid\b|\bcube\b|surface area|cylinder|hemisphere|cone\b|spherical|sphere\b|solid .* radius|wire is bent"),
    ("Geometry", "Circles and tangents", "geometry", r"cyclic quadrilateral|circumradius|circumcentre|circumcenter|incircle|inradius|incentre|incenter|chords?\b|tangent .*circle|inscribed .*circle|\bcircle\b"),
    ("Geometry", "Triangles and similarity", "geometry", r"similar triangle|congruent|angle bisector|medians? of|triangles?\b|[△∆Δ]"),
    ("Mensuration", "Plane figures and area", "mensuration_2d", r"perimeter|\barea\b|rectangle|trapezi|parallelogram|quadrilateral|rhombus"),
    ("Geometry", "Lines and angles", "geometry", r"complementary angles|supplementary angles|parallel lines|transversal|polygon|interior angles|\bangle\b"),
    ("Arithmetic", "Averages and ages", "average", r"\baverage\b|\bmean of\b|average age"),
    ("Arithmetic", "Ratio, proportion and ages", "ratio_proportion", r"\bratios?\b|proportion|age of|ages of|years (?:ago|hence)|directly varies|inversely varies|varies (?:directly|inversely)"),
    ("Arithmetic", "Percentages and change", "percentage", r"percentage|percent|%|population|votes|passing marks|marked absent"),
    ("Number System", "HCF and LCM", "hcf_lcm", r"\b(?:lcm|hcf|gcd)\b|least common|highest common|greatest common"),
    ("Number System", "Divisibility and remainders", "number_system", r"divisible|divisibility|divisor|remainder|unit.?s digit|last digit|prime number|prime factor|\bdigits?\b|integer|least number|greatest number|even numbers|odd numbers|natural numbers|whole numbers|fraction"),
    ("Number System", "Powers, roots and indices", "power_indices", r"square root|cube root|\bsurds?\b|\bexponents?\b|power of|[√∛]|indices"),
    ("Algebra", "Expressions and equations", "algebra", r"polynomial|quadratic|equations?|identity|factor of|value of [a-z](?:[\s,.+²³]|$)|\b[a-z][²³]\b|\b\d*[xyz]\b\s*[=+−-]"),
    ("Number System", "Numerical expressions", "simplification", r"simplif|evaluate|value of (?:the|following)|[÷×]|find the value|what is the value"),
)
REASONING = (
    ("Non-verbal Reasoning", "Mirrors and water images", "mirror_water_image", r"mirror|water image"),
    ("Non-verbal Reasoning", "Paper folding and cutting", "paper_cutting", r"paper (?:is |was )?(?:fold|cut)|unfold|folding of (?:a|the) paper|sheet of paper"),
    ("Non-verbal Reasoning", "Embedded figures", "embedded_figures", r"embedded|hidden figure|figure is hidden|contains the given figure"),
    ("Non-verbal Reasoning", "Figure counting", "counting_figures", r"how many (?:squares|triangles|rectangles|circles|lines|figures)|count .* (?:squares|triangles|rectangles|figures)"),
    ("Non-verbal Reasoning", "Dice and cubes", "dice_cube", r"\bdice\b|\bdie\b|\bcubes?\b|opposite face"),
    ("Non-verbal Reasoning", "Figure series and completion", "figure_series", r"figure (?:series|pattern|that will replace|that will come)|(?:complete|completes) (?:the |given )?(?:figure|pattern)|which figure|figures? follow(?:s|ing)"),
    ("Logical Reasoning", "Venn diagrams and sets", "venn_diagram", r"venn|diagram.*relationship|relationship.*diagram|triangle represents|square represents|rectangle represents"),
    ("Logical Reasoning", "Syllogisms", "syllogism", r"statements? and (?:the )?(?:following )?conclusions?|conclusions? (?:logically )?follow|statements? are given|some .* are .*\n(?:some|all|no)"),
    ("Logical Reasoning", "Statements and inferences", "statement_conclusion", r"assumptions?|conclusions?|arguments?|course of action|assertion"),
    ("Verbal Reasoning", "Blood relations", "blood_relations", r"blood relation|related to|\b(?:mother|father|sister|brother|son|daughter|nephew|niece|wife|husband|grandfather|grandmother)\b"),
    ("Analytical Reasoning", "Direction and distance", "direction_sense", r"\b(?:north|south|east|west)(?:ern)?\b|which direction|walks .*metres|turns? (?:to (?:the |his |her )?)?(?:left|right)|faces? (?:the )?(?:sun|rising)"),
    ("Analytical Reasoning", "Seating and scheduling", "sitting_arrangement", r"(?:is |are )?sitting|seated|seats|sitting arrangement|faces? (?:the )?cent(?:er|re)|arranged in a (?:row|circle)|days of (?:the )?week|topmost floor|person lives"),
    ("Analytical Reasoning", "Order and ranking", "order_ranking", r"\brank\b|\bposition\b.*(?:from|left|right)|tallest|shortest|oldest|youngest|heaviest|lightest|from (?:his|her) (?:left|right)|\branks?\b|in a row"),
    ("Analytical Reasoning", "Clocks and calendars", "clock_calendar", r"which day|what day|day of the week|leap year|\bcalendar\b|\bclock\b"),
    ("Verbal Reasoning", "Coding and decoding", "coding_decoding", r"\bcod(?:e|es|ed|ing)\b|language .* written|cipher"),
    ("Analytical Reasoning", "Mathematical operations", "mathematical_operation", r"interchang|signs? (?:are|should be)|equation (?:correct|true)|mathematical (?:sign|operation)|symbol[s]? denote|represents? (?:addition|multiplication|division|subtraction)"),
    ("Verbal Reasoning", "Classification and odd one out", "classification", r"odd (?:one|word|number|letter|set)|odd.?one.?out|different from the rest|three of .*alike|three are alike|three .*similar|does not belong|different from the other|not belong"),
    ("Verbal Reasoning", "Dictionary order and word formation", "word_formation", r"dictionary|meaningful word|cannot be formed|can be formed|letter[s]? of the word|arrange .* words|alphabetical order"),
    ("Analytical Reasoning", "Number and letter analogies", "analogy", r"related .* (?:same|similar) way|same way as|:.*::|analogy|analogous"),
    ("Analytical Reasoning", "Number and letter series", "series", r"\bseries\b|\bsequence\b|sequentially placed|\bnext term\b|complete the pattern"),
    ("Analytical Reasoning", "Matrices and missing values", "missing_number", r"missing number|missing term|question mark|\bmatrix\b|\bmissing figure\b"),
)


def classify(row, ocr):
    rules = QUANT if row["subject"] == "QUANT" else REASONING
    combined = " ".join((row["text"], ocr)).strip()
    for topic, subtopic, pattern, rule in rules:
        if re.search(rule, combined, re.I | re.S):
            break
    else:
        topic = "Quantitative Aptitude" if row["subject"] == "QUANT" else "General Intelligence and Reasoning"
        subtopic = "Pending topic review"
        pattern = "unclassified"
    if pattern in {"data_interpretation", "sitting_arrangement", "paper_cutting", "embedded_figures"} or len(combined.split()) > 85:
        difficulty = "HARD"
    elif pattern in {"classification", "word_formation", "blood_relations", "number_system", "simplification"} and len(combined.split()) < 25:
        difficulty = "EASY"
    else:
        difficulty = "MEDIUM"
    row.update(topic=topic, subtopic=subtopic, pattern=pattern, difficulty=difficulty)
    row["verification"]["classification"] = "pending_review" if pattern == "unclassified" else "heuristic"


def lookup_executable(name):
    match = shutil.which(name)
    if match:
        return match
    windows_tesseract = Path("C:/Program Files/Tesseract-OCR/tesseract.exe")
    return str(windows_tesseract) if name == "tesseract" and windows_tesseract.exists() else None


def read_image_batch(tesseract, assets, batch):
    tiles = []
    for filename in batch:
        with Image.open(assets / filename.removeprefix("/pyq/")) as img:
            scale = min(3.0, 1100 / img.width)
            tiles.append(img.convert("RGB").resize((round(img.width * scale), round(img.height * scale))))
    panel = Image.new("RGB", (max(tile.width for tile in tiles) + 30, sum(tile.height + 25 for tile in tiles)), "white")
    bounds = []
    offset = 12
    for tile in tiles:
        panel.paste(tile, (12, offset))
        bounds.append((offset, offset + tile.height))
        offset += tile.height + 25
    blob = io.BytesIO()
    panel.save(blob, format="PNG")
    result = subprocess.run(
        [tesseract, "stdin", "stdout", "-l", "eng", "--psm", "11", "tsv"],
        input=blob.getvalue(), capture_output=True, check=True, env={**os.environ, "OMP_THREAD_LIMIT": "1"},
    )
    words = defaultdict(list)
    for row in csv.DictReader(io.StringIO(result.stdout.decode("utf-8", errors="replace")), delimiter="\t"):
        if not row.get("text") or row["level"] != "5":
            continue
        top = int(row["top"])
        for n, (start, end) in enumerate(bounds):
            if start <= top < end:
                words[n].append(row["text"])
                break
    return {name: " ".join(words[n]) for n, name in enumerate(batch)}


def ocr_images(rows, assets, jobs):
    paths = sorted({row["image"] for row in rows if row["image"] and len(row["text"]) < 80})
    tesseract = lookup_executable("tesseract")
    if not paths or not tesseract:
        return {}
    print(f"Reading {len(paths)} different prompt images for search and classification", flush=True)
    result = {}
    batches = [paths[start:start+12] for start in range(0, len(paths), 12)]
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        for i, mapped in enumerate(pool.map(lambda batch: read_image_batch(tesseract, assets, batch), batches), 1):
            result.update(mapped)
            if i % 30 == 0:
                print(f"Read {i} of {len(batches)} image batches", flush=True)
    return result


def fingerprint(row):
    stem = (compare_text(row["text"]), row["image"])
    options = [(compare_text(option["text"]), option["image"]) for option in row["options"]]
    content = (row["subject"], stem, sorted(options))
    return json.dumps(content, ensure_ascii=False), options["ABCD".index(row["correct_option"])]


def deduplicate(rows, quarantine):
    by_content = defaultdict(list)
    by_source = defaultdict(list)
    answer_choices = {}
    blocked = set()
    for index, row in enumerate(rows):
        content, correct = fingerprint(row)
        by_content[content].append(index)
        by_source[row["source"]["question_id"]].append(index)
        answer_choices[index] = correct
    for indexes in [*by_content.values(), *by_source.values()]:
        if len({answer_choices[i] for i in indexes}) > 1:
            for i in indexes:
                if i not in blocked:
                    quarantine.append(dict(rows[i]["source"], reason="conflicting_key_for_duplicate"))
                    blocked.add(i)
    duplicates = []
    for groups in (by_content, by_source):
        for indexes in groups.values():
            retained = [i for i in indexes if i not in blocked]
            if len(retained) < 2:
                continue
            for index in retained[1:]:
                duplicates.append(dict(rows[index]["source"], retained=rows[retained[0]]["source"]))
                blocked.add(index)
    return [row for i, row in enumerate(rows) if i not in blocked], duplicates


def legacy_audit(rows, ocr):
    by_stem = defaultdict(list)
    for row in rows:
        for value in {compare_text(row["text"]), compare_text(ocr.get(row["image"], ""))} - {""}:
            by_stem[(row["subject"], value)].append(row)
    results = []
    for file in sorted((PROJECT / "Jsons" / "questions" / "2024").glob("*.json")):
        for index, legacy in enumerate(json.loads(file.read_text(encoding="utf-8-sig")), 1):
            subject = legacy.get("subject", "")
            candidates = by_stem.get((subject, compare_text(legacy.get("text", ""))), [])
            shift = legacy.get("source", {}).get("shift", "")
            exact_shift = [row for row in candidates if compare_text(row["source"]["shift"]) == compare_text(shift)]
            entry = {"file": file.name, "row": index, "legacy_answer": legacy.get("correct_option", "")}
            if len(exact_shift) != 1:
                entry["status"] = "source_match_unresolved"
            else:
                row = exact_shift[0]
                entry["source"] = row["source"]
                entry["keyed_answer"] = row["correct_option"]
                legacy_options = [(i["id"], compare_text(i.get("text", ""))) for i in legacy.get("options", [])]
                current_options = [(i["id"], compare_text(i.get("text", ""))) for i in row["options"]]
                if [i for i, value in legacy_options if value and value != "[image]"] != list("ABCD") or legacy_options != current_options:
                    entry["status"] = "options_require_review"
                elif entry["legacy_answer"] == entry["keyed_answer"]:
                    entry["status"] = "matches_pdf_key"
                else:
                    entry["status"] = "legacy_answer_mismatch"
            results.append(entry)
    return results


def checksum(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidates", type=Path, help="Directory generated by verify_ssc_cgl.py")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--assets", type=Path, default=DEFAULT_ASSETS)
    parser.add_argument("--jobs", type=int, default=min(4, os.cpu_count() or 1))
    parser.add_argument("--ocr-cache", type=Path)
    parser.add_argument("--skip-ocr", action="store_true")
    args = parser.parse_args()
    all_rows = read_json(args.candidates / "_candidates.json")
    quarantine = read_json(args.candidates / "quarantine.json")
    rows, duplicates = deduplicate(all_rows, quarantine)
    if args.skip_ocr:
        ocr = {}
    elif args.ocr_cache and args.ocr_cache.exists():
        ocr = read_json(args.ocr_cache)
    else:
        ocr = ocr_images(rows, args.assets, args.jobs)
        if args.ocr_cache:
            write_json(args.ocr_cache, ocr)
    for row in rows:
        classify(row, ocr.get(row["image"], ""))
    archive = legacy_audit(all_rows, ocr)
    summary = Counter()
    year_rows = defaultdict(list)
    for row in rows:
        candidate = row.pop("_candidate")
        summary["unanswered"] += not bool(candidate)
        summary["candidate_differs_from_key"] += bool(candidate and candidate != row["correct_option"])
        year_rows[row["source"]["year"]].append(row)
    manifest = {
        "schema_version": 1,
        "scope": "English-language SSC CGL Quant and Reasoning",
        "publication_status": "pending_approval",
        "verified_count": len(rows),
        "quarantined_count": len(quarantine),
        "excluded_duplicate_count": len(duplicates),
        "answer_key_independence": dict(summary),
        "legacy_audit": dict(Counter(item["status"] for item in archive)),
        "assets": len({image for row in rows for image in [row["image"], *(i["image"] for i in row["options"])] if image}),
        "json": [],
    }
    for year, entries in sorted(year_rows.items()):
        path = args.output / f"{year}.json"
        write_json(path, entries)
        manifest["json"].append({
            "file": path.name, "year": year, "count": len(entries), "sha256": checksum(path),
            "by_subject": dict(Counter(row["subject"] for row in entries)),
            "classification_pending": sum(row["pattern"] == "unclassified" for row in entries),
        })
    for name, records in (("legacy-audit", archive), ("quarantine", quarantine), ("duplicates", duplicates), ("papers", read_json(args.candidates / "papers.json"))):
        path = args.output / f"{name}.json"
        write_json(path, records)
        manifest["json"].append({"file": path.name, "count": len(records), "sha256": checksum(path)})
    write_json(args.output / "manifest.json", manifest)
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
