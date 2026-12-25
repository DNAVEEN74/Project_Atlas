# Source-keyed SSC CGL review bundle

The yearly JSON files contain 4,174 English-language Quantitative Aptitude and Reasoning questions prepared for review. Open [the offline viewer](../../review-assets/review.html) and select one or more yearly or audit JSON files. The viewer reads local files and displays local figures without making network requests.

Each keyed row traces to a PDF question ID, question number, source filename, and page. The extractor requires four sequential colored option labels, exactly one green marker, and three red markers. Embedded prompt and choice images preserve the source's equations, tables, and diagrams. Candidate responses are excluded from the review bundle. Topic, subtopic, pattern, and difficulty are estimated from PDF text and locally recognized prompt imagery. Rows with an unresolved topic use `unclassified` and show a review flag.

The paper's colored key identifies the correct choice. Reviewers can add optional hints and worked solutions in the admin editor or supply them as `hint` and `solution` in the import JSON.

Yearly filenames follow the folders in the supplied library. The actual examination date and shift are recorded in each row, including papers taken in a different calendar year. Older files might have been collected under a different exam cycle.

- `manifest.json` records counts and SHA-256 checksums for the yearly JSON and report files.
- `legacy-audit.json` compares the checked-in 2024 rows with the PDF source. A result is conclusive only when the normalized prompt, shift, and all four option texts align. The audit does not overwrite older records.
- `quarantine.json` tracks questionable extraction blocks and duplicate key conflicts. `duplicates.json` tracks redundant questions and the retained source.
- `papers.json` accounts for every PDF and records the source checksums. Papers without machine-readable labels and excluded sections contribute no verified rows.
- `../../review-assets/pyq` holds offline figures. These assets are generated from the local papers and excluded from Git. Each filename includes the figure's SHA-256 checksum.

## Reproduce and check the bundle

From the `project` directory, use Python 3.11 or later with `pypdfium2` and Pillow. Tesseract with the English language pack is used for image-assisted classification. Its OCR output is provisional and never determines an answer.

```text
python scripts/extractors/verify_ssc_cgl.py --output scripts/output/ssc-source
python scripts/extractors/classify_ssc_cgl.py scripts/output/ssc-source
python scripts/extractors/prepare_ssc_pyq_assets.py
```

An admin can preview one yearly array at a time at `/admin/import` and create drafts. At `/admin/review`, a content reviewer can edit drafts. An admin can approve and publish, archive, or restore questions. The application reads figures from `Jsons/review-assets/pyq` on the filesystem of the running server, so include or mount that directory when running the app elsewhere. The media endpoint exposes each figure publicly while a published question references it. If an approved subset needs separate static packaging, provide an explicit JSON array of approved PDF question IDs to `prepare_ssc_pyq_assets.py --approved-ids <file>`.
