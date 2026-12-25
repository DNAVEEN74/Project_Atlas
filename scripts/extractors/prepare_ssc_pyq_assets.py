#!/usr/bin/env python3
"""Check local SSC CGL review files and stage assets for explicitly approved IDs."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil

from verify_ssc_cgl import DEFAULT_ASSETS, DEFAULT_OUTPUT, PROJECT

ASSET_PATTERN = re.compile(r"^/pyq/([0-9a-f]{2})/([0-9a-f]{64})\.png$")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def checksum(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def checked_bundle(output):
    manifest = read(output / "manifest.json")
    ids = {}
    for entry in manifest["json"]:
        path = output / entry["file"]
        if checksum(path) != entry["sha256"]:
            raise ValueError(f"Checksum mismatch for {path.name}")
        records = read(path)
        if len(records) != entry["count"]:
            raise ValueError(f"Unexpected row count for {path.name}")
        if "year" not in entry:
            continue
        for row in records:
            key = row["source"]["question_id"]
            evidence = row["verification"]
            options = row["options"]
            if (
                key in ids or row["is_live"] or row["subject"] not in {"QUANT", "REASONING"}
                or evidence["method"] != "source_answer_marker" or evidence["status"] != "verified"
                or evidence["marker_color"] != "green" or evidence["page"] not in row["source"]["pages"]
                or [option["id"] for option in options] != list("ABCD")
                or row["correct_option"] not in {"A", "B", "C", "D"}
                or evidence["marker"] != f"{'ABCD'.index(row['correct_option']) + 1}."
                or not all(item["text"].strip() or item["image"] for item in [row, *options])
            ):
                raise ValueError(f"Invalid verified row {key}")
            ids[key] = row
    if len(ids) != manifest["verified_count"]:
        raise ValueError("Verified total differs from manifest")
    return ids


def checked_asset_names(rows, assets):
    names = {}
    for row in rows:
        for item in [row, *row["options"]]:
            url = item["image"]
            if not url or url in names:
                continue
            match = ASSET_PATTERN.fullmatch(url)
            if not match or not match[2].startswith(match[1]):
                raise ValueError(f"Invalid review asset path {url}")
            name = Path(match[1]) / (match[2] + ".png")
            if checksum(assets / name) != match[2]:
                raise ValueError(f"Checksum mismatch for {url}")
            names[url] = name
    return names.values()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--assets", type=Path, default=DEFAULT_ASSETS)
    parser.add_argument("--approved-ids", type=Path, help="Optional JSON array of explicitly approved PDF question IDs")
    parser.add_argument("--destination", type=Path, default=PROJECT / "public" / "pyq")
    args = parser.parse_args()
    bundle = checked_bundle(args.bundle)
    if args.approved_ids is None:
        assets = checked_asset_names(bundle.values(), args.assets)
        print(f"Checked {len(bundle)} pending records and {len(assets)} local assets.")
        return
    approved = read(args.approved_ids)
    if not isinstance(approved, list) or not approved or not all(isinstance(key, str) and key in bundle for key in approved):
        raise ValueError("The approval list must contain known PDF question IDs as strings")
    names = checked_asset_names((bundle[key] for key in approved), args.assets)
    for name in names:
        destination = args.destination / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(args.assets / name, destination)
    print(f"Staged {len(names)} assets for {len(set(approved))} approved records.")


if __name__ == "__main__":
    main()
