#!/usr/bin/env python3
"""Build a local, source-keyed SSC CGL review bundle. Makes no database calls."""

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import ctypes
from dataclasses import dataclass
import hashlib
import io
import json
import os
from pathlib import Path
import re
import unicodedata

from PIL import Image, ImageChops
import pypdfium2 as pdfium
from pypdfium2 import raw

PROJECT = Path(__file__).resolve().parents[2]
DEFAULT_PAPERS = PROJECT.parent / "docs" / "PYQs" / "SSC" / "CGL"
DEFAULT_OUTPUT = PROJECT / "Jsons" / "questions" / "verified"
DEFAULT_ASSETS = PROJECT / "Jsons" / "review-assets" / "pyq"
QUESTION = re.compile(r"^Q\s*\.\s*(\d{1,3})(?=\s|$)")
OPTION = re.compile(r"^([1-4])\.(?:\s*|$)")
SECTION = re.compile(r"^Section\s*:\s*(.*)", re.I)
BAD_CHAR = re.compile(r"[\ufffd\ue000-\uf8ff]")
LETTERS = "ABCD"


@dataclass
class Item:
    page: int
    x: float
    y: float
    right: float
    bottom: float
    text: str
    color: str
    obj: object = None

    @property
    def point(self):
        return self.page, self.y

    @property
    def center(self):
        return (self.y + self.bottom) / 2


def normalized(value):
    value = unicodedata.normalize("NFC", value)
    return value.translate(str.maketrans({"ﬁ": "fi", "ﬂ": "fl", "\u200b": "", "\u00ad": ""}))


def compare_text(value):
    value = normalized(value).casefold()
    value = value.replace(r"\%", "%").replace(r"\times", "×").replace("−", "-")
    value = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"\1/\2", value)
    value = re.sub(r"\\sqrt\{([^{}]+)\}", r"√\1", value)
    return re.sub(r"[\s$`]+", "", value)


def color_name(obj):
    color = [ctypes.c_uint() for _ in range(4)]
    if not raw.FPDFPageObj_GetFillColor(obj, *color):
        return ""
    r, g, b, alpha = (item.value for item in color)
    if alpha < 128:
        return ""
    if g >= 100 and g - max(r, b) >= 40:
        return "green"
    if r >= 140 and r - max(g, b) >= 55:
        return "red"
    return ""


def page_items(page, page_number):
    height = page.get_height()
    textpage = page.get_textpage()
    words, images = [], []
    for obj in page.get_objects(filter=(raw.FPDF_PAGEOBJ_TEXT, raw.FPDF_PAGEOBJ_IMAGE)):
        x, bottom, right, y = obj.get_bounds()
        if obj.type == raw.FPDF_PAGEOBJ_IMAGE:
            if obj.level == 0:
                images.append(Item(page_number, x, height-y, right, height-bottom, "", "", obj))
            continue
        size = raw.FPDFTextObj_GetText(obj, textpage, None, 0)
        if size <= 2:
            continue
        buffer = (ctypes.c_ushort * (size // 2))()
        raw.FPDFTextObj_GetText(obj, textpage, buffer, size)
        value = normalized(bytes(buffer).decode("utf-16-le", errors="replace").strip("\x00 \t\r\n"))
        if value:
            words.append(Item(page_number, x, height-y, right, height-bottom, value, color_name(obj)))
    textpage.close()
    return sorted(words, key=lambda item: (item.y, item.x)), images


def subject_for(section):
    section = section.casefold()
    if re.search(r"quantitative aptitude|mathematical abilities|quantitative abilities|mathematics", section):
        return "QUANT"
    if re.search(r"intelligence|reasoning", section):
        return "REASONING"
    return ""


def phrase(items):
    lines = []
    for item in sorted(items, key=lambda item: (item.page, item.center, item.x)):
        if lines and lines[-1][0].page == item.page and abs(lines[-1][0].center - item.center) < 2.8:
            lines[-1].append(item)
        else:
            lines.append([item])
    return "\n".join(" ".join(i.text for i in sorted(line, key=lambda i: i.x)) for line in lines)


def intersects(item, top, stop):
    return top <= (item.page, item.center) < stop


def question_id(items, label):
    if label is None:
        return ""
    same_line = [item for item in items if item.page == label.page and abs(item.center-label.center) <= 3 and item.x >= label.x]
    match = re.search(r"Question ID\s*:\s*(\d{6,})\b", phrase(same_line), flags=re.I)
    return match[1] if match else ""


def candidate_value(items, label):
    if label is None:
        return ""
    same_line = [item for item in items if item.page == label.page and abs(item.center-label.center) <= 4 and item.x >= label.x]
    match = re.search(r"Chosen Option\s*:\s*([1-4])\b", phrase(same_line), flags=re.I)
    return LETTERS[int(match[1]) - 1] if match else ""


def png_item(item):
    bmp = item.obj.get_bitmap()
    image = bmp.to_pil().convert("RGBA")
    canvas = Image.new("RGBA", image.size, "white")
    canvas.alpha_composite(image)
    image = canvas.convert("RGB")
    bmp.close()
    box = ImageChops.difference(image, Image.new("RGB", image.size, "white")).convert("L").point(
        lambda px: 255 if px > 20 else 0
    ).getbbox()
    if not box:
        return None
    return image.crop((max(0, box[0]-2), max(0, box[1]-2), min(image.width, box[2]+2), min(image.height, box[3]+2)))


def asset_url(items, assets):
    if not items:
        return ""
    pictures = [png_item(item) for item in sorted(items, key=lambda item: (item.page, item.y, item.x))]
    if any(picture is None or picture.width < 3 or picture.height < 3 for picture in pictures):
        return None
    canvas = Image.new("RGB", (max(p.width for p in pictures), sum(p.height for p in pictures) + 5 * (len(pictures)-1)), "white")
    y = 0
    for picture in pictures:
        canvas.paste(picture, (0, y))
        y += picture.height + 5
    stream = io.BytesIO()
    canvas.save(stream, "PNG", optimize=True)
    content = stream.getvalue()
    digest = hashlib.sha256(content).hexdigest()
    target = assets / digest[:2] / f"{digest}.png"
    target.parent.mkdir(exist_ok=True)
    if not target.exists():
        try:
            with target.open("xb") as handle:
                handle.write(content)
        except FileExistsError:
            pass
    return f"/pyq/{digest[:2]}/{digest}.png"


def section_events(items):
    for item in items:
        m = SECTION.match(item.text)
        if not m:
            continue
        if not m[1].strip():
            other = [i for i in items if i.page == item.page and abs(i.center-item.center) <= 3 and i.x > item.x]
            section = phrase(other).strip()
        else:
            section = m[1].strip()
        if section:
            yield item.point, section


def color_groups(start, end, words):
    colors = [word for word in words if word.color and OPTION.match(word.text) and intersects(word, start, end)]
    if len(colors) != 4:
        return colors, "expected_four_colored_option_labels"
    if [int(OPTION.match(item.text)[1]) for item in colors] != [1, 2, 3, 4]:
        return colors, "unexpected_source_option_order"
    if Counter(item.color for item in colors) != {"red": 3, "green": 1}:
        return colors, "ambiguous_source_key"
    if max(i.x for i in colors) - min(i.x for i in colors) > 8:
        return colors, "unaligned_source_option_labels"
    return colors, ""


def extract_block(block, images, source, subject, assets):
    q, *following = block
    q_label = QUESTION.match(q.text)
    ans = next((i for i in following if i.text == "Ans" and abs(i.x - q.x) < 10), None)
    label = next((i for i in following if i.text.casefold().startswith("question id")), None)
    chosen = next((i for i in following if i.text.casefold().startswith("chosen option")), None)
    source = dict(source, question_number=int(q_label[1]), question_id=question_id(following, label))
    start_page, end_page = q.page, label.page if label else q.page
    source["pages"] = list(range(start_page, end_page + 1))
    if not (ans and source["question_id"]):
        return None, dict(source, reason="missing_answer_or_question_id")
    if ans.point >= label.point or (end_page - start_page) > 2:
        return None, dict(source, reason="invalid_question_boundaries")
    start = (ans.page, ans.y - 3)
    colors, flag = color_groups(start, label.point, following)
    if flag:
        return None, dict(source, reason=flag)
    key = next(i for i, item in enumerate(colors) if item.color == "green")
    evidence = {
        "status": "verified",
        "method": "source_answer_marker",
        "page": colors[key].page,
        "marker": f"{key + 1}.",
        "marker_color": "green",
    }
    selected = candidate_value(following, chosen)
    prompt = q.text[q_label.end():].strip()
    stem_words = [i for i in following if i.point < (ans.page, ans.y - 1.8)]
    remaining = phrase(stem_words)
    stem = "\n".join(filter(None, (prompt, remaining)))
    # The answer label sits at the beginning of the first option, outside the stem.
    stem_assets = [
        i for i in images
        if i.x > q.x + 8 and i.right <= 550 and i.x < 255
        and (q.page, q.y-3.5) <= i.point
        and (i.page, i.bottom) <= (ans.page, ans.y+2.8)
    ]
    image = asset_url(stem_assets, assets)
    if image is None or (len(stem.strip()) < 5 and not image) or BAD_CHAR.search(stem):
        return None, dict(source, reason="missing_or_unreadable_prompt", keyed_answer=LETTERS[key])
    options = []
    assigned = set()
    for index, marker in enumerate(colors):
        current = OPTION.match(marker.text)
        option = marker.text[current.end():].strip()
        end = colors[index + 1].point if index < 3 else label.point
        inline = [
            i for i in following if i is not marker and i.x >= marker.right-0.8
            and i.x < label.x + 50
            and (marker.page, marker.y-2) <= i.point < end
        ]
        option = "\n".join(filter(None, (option, phrase(inline))))
        option_assets = [
            i for i in images
            if i.page == marker.page and i.x >= marker.x+5.1 and i.x < marker.x + 190
            and i.right <= 550 and i.y - 2 <= marker.center <= i.bottom + 3
            and i.right > marker.right - 1
        ]
        if any(id(i) in assigned for i in option_assets):
            return None, dict(source, reason="figure_overlaps_options", keyed_answer=LETTERS[key])
        assigned.update(map(id, option_assets))
        pic = asset_url(option_assets, assets)
        if pic is None or not (option or pic) or BAD_CHAR.search(option):
            return None, dict(source, reason="missing_or_unreadable_option", keyed_answer=LETTERS[key])
        options.append({"id": LETTERS[index], "text": option, "image": pic})
    if len({(compare_text(o["text"]), o["image"]) for o in options}) != 4:
        return None, dict(source, reason="duplicate_options", keyed_answer=LETTERS[key])
    if re.search(r"\b(?:given figure|following figure|following table|given graph|pie chart|bar graph|table below|figure below|given diagram|study the (?:graph|diagram|table|figure|chart))\b", stem, re.I):
        if not (image or any(i["image"] for i in options)):
            return None, dict(source, reason="referenced_visual_not_extracted", keyed_answer=LETTERS[key])
    return {
        "text": stem, "image": image, "options": options, "correct_option": LETTERS[key],
        "solution": "", "subject": subject, "source": source, "verification": evidence,
        "is_live": False,
        "_candidate": selected,
    }, None


def source_details(path, pages):
    first = [item for page in pages[:5] for item in page]
    first_text = "\n".join(item.text for item in first)
    date = re.search(r"\b(\d{2})[/.-](\d{2})[/.-](20\d{2})\b", path.name)
    if not date:
        date = re.search(r"\b(\d{2})/(\d{2})/(20\d{2})\b", first_text)
    if date:
        day = ".".join(date.groups())
    elif match := re.search(r"-(\d{2})-([A-Za-z]+)-(20\d{2})-", path.name):
        try:
            from datetime import datetime
            day = datetime.strptime(" ".join(match.groups()), "%d %B %Y").strftime("%d.%m.%Y")
        except ValueError:
            day = ""
    else:
        day = ""
    tier = 2 if re.search(r"tier\W*(?:ii\b|2\b)|paper-i-en|maths|\bt2\b", path.name + " " + first_text[:900], re.I) else 1
    time = re.search(r"(\d{1,2})[.:](\d{2})[-\s]*(AM|PM)[-\s–]+(\d{1,2})[.:](\d{2})[-\s]*(AM|PM)", path.name, re.I)
    if not time:
        time = re.search(r"(\d{1,2})[.:](\d{2})[-\s]*(AM|PM)[-\s–]+(\d{1,2})[.:](\d{2})[-\s]*(AM|PM)", first_text, re.I)
    if time:
        h1, m1, a1, h2, m2, a2 = time.groups()
        slot = f"{int(h1):02d}:{m1} {a1.upper()} - {int(h2):02d}:{m2} {a2.upper()}"
    elif match := re.search(r"Shift-(\d)", path.name, re.I):
        slot = f"Shift {match[1]}"
    else:
        slot = ""
    year = int(path.parent.name)
    shift = " ".join(filter(None, (f"Tier {tier} -", day, slot))).rstrip(" -")
    return {
        "exam": f"SSC CGL {year}", "year": year, "shift": shift, "exam_date": day,
        "file_name": path.name, "tier": tier,
    }


def extract_file(args):
    path, assets = args
    with path.open("rb") as handle:
        paper_hash = hashlib.file_digest(handle, "sha256").hexdigest()
    report = {"file": path.name, "year": int(path.parent.name), "sha256": paper_hash}
    questions, quarantine = [], []
    with pdfium.PdfDocument(path) as document:
        words, pictures = [], []
        pages = []
        for number, page in enumerate(document, 1):
            items, images = page_items(page, number)
            words.extend(items)
            pictures.extend(images)
            pages.append(items)
        source = source_details(path, pages)
        events = sorted(section_events(words))
        if not events and re.search(r"maths|quant", path.name, re.I):
            events = [((1, 0), "Quantitative Abilities")]
        starts = [i for i, item in enumerate(words) if QUESTION.match(item.text) and item.x < 100 and not item.color]
        counts = Counter()
        if not starts:
            report["reason"] = "no_machine_readable_question_markers"
        elif not events:
            report["reason"] = "no_machine_readable_target_section"
        sources = {point: source for point, heading in events}
        if "combined" in path.name.casefold():
            for point, heading in events:
                number, y = point
                before = [item for item in pages[number-1] if item.y <= y]
                sources[point] = source_details(path, [before]) if before else source
        for start, stop in zip(starts, [*starts[1:], len(words)]):
            anchor = words[start]
            active = [(point, heading) for point, heading in events if point < anchor.point]
            if not active:
                continue
            section_point, heading = active[-1]
            subject = subject_for(heading)
            if not subject:
                continue
            counts[subject] += 1
            end = words[stop].point if stop < len(words) else (len(document)+1, 0)
            segment = [i for i in pictures if (anchor.page, anchor.y-3.5) <= i.point < end]
            row, rejected = extract_block(words[start:stop], segment, dict(sources[section_point], section=heading), subject, assets)
            if rejected:
                quarantine.append(rejected)
            else:
                questions.append(row)
        report["identified"] = dict(counts)
        report["keyed_candidates"] = len(questions)
        report["quarantined"] = len(quarantine)
    return questions, quarantine, report


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--papers", type=Path, default=DEFAULT_PAPERS)
    parser.add_argument("--output", type=Path, default=PROJECT / "scripts" / "output" / "ssc-source")
    parser.add_argument("--assets", type=Path, default=DEFAULT_ASSETS)
    parser.add_argument("--jobs", type=int, default=min(4, os.cpu_count() or 1))
    parser.add_argument("--year", action="append", choices=list(map(str, range(2019, 2025))))
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    directories = args.year or list(map(str, range(2019, 2025)))
    files = [path for year in directories for path in sorted((args.papers / year).glob("*.pdf"))]
    if args.limit:
        files = files[:args.limit]
    args.assets.mkdir(parents=True, exist_ok=True)
    all_rows, all_quarantine, reports = [], [], []
    with ProcessPoolExecutor(max_workers=args.jobs) as pool:
        for rows, skipped, paper in pool.map(extract_file, [(p, args.assets) for p in files]):
            all_rows.extend(rows)
            all_quarantine.extend(skipped)
            reports.append(paper)
            print(paper["year"], paper["file"], paper["keyed_candidates"], paper["quarantined"], paper.get("reason", ""), flush=True)
    write_json(args.output / "_candidates.json", all_rows)
    write_json(args.output / "quarantine.json", all_quarantine)
    write_json(args.output / "papers.json", reports)


if __name__ == "__main__":
    main()
