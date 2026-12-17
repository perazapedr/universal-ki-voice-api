#!/usr/bin/env python3
"""Scan files/ directory and build catalog.json for GitHub Pages."""

from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES_DIR = ROOT / "files"
METADATA_PATH = FILES_DIR / "metadata.json"
OUTPUT_PATH = ROOT / "catalog.json"

TEXT_EXTENSIONS = {
    ".md", ".markdown", ".txt", ".json", ".yaml", ".yml", ".toml",
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".sh",
    ".html", ".css", ".csv", ".xml", ".svg", ".sql", ".env.example",
}

IGNORED_NAMES = {"metadata.json", ".DS_Store", "Thumbs.db"}


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", text.strip().lower()).strip("-")
    return slug or "file"


def parse_frontmatter(raw: str) -> tuple[dict[str, str], str]:
    """Parse basic YAML frontmatter without external dependencies."""
    lines = raw.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, raw

    end_idx = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end_idx = idx
            break

    if end_idx is None:
        return {}, raw

    fm_lines = lines[1:end_idx]
    body = "\n".join(lines[end_idx + 1 :])
    meta: dict[str, str] = {}

    i = 0
    while i < len(fm_lines):
        line = fm_lines[i]
        match = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*)$", line)
        if not match:
            i += 1
            continue

        key = match.group(1).strip()
        val = match.group(2).strip()
        if val in {">-", ">", "|-", "|"}:
            block_lines: list[str] = []
            i += 1
            while i < len(fm_lines) and (fm_lines[i].startswith("  ") or fm_lines[i].strip() == ""):
                block_lines.append(fm_lines[i].strip())
                i += 1
            joiner = "\n" if val.startswith("|") else " "
            meta[key] = re.sub(r"\s+", " ", joiner.join(b for b in block_lines if b)).strip()
            continue

        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        meta[key] = val
        i += 1

    return meta, body


def extract_markdown_heading(body: str) -> str:
    for line in body.splitlines():
        m = re.match(r"^#\s+(.+)$", line.strip())
        if m:
            return m.group(1).strip()
    return ""


def load_metadata() -> dict:
    if not METADATA_PATH.exists():
        return {}
    with METADATA_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def build_catalog() -> dict:
    metadata = load_metadata()
    site_meta = metadata.get("site", {})
    item_overrides = metadata.get("items", {})

    items: list[dict] = []
    used_ids: set[str] = set()

    if FILES_DIR.exists():
        all_files = sorted(
            (p for p in FILES_DIR.rglob("*") if p.is_file()),
            key=lambda p: p.relative_to(FILES_DIR).as_posix().lower(),
        )
    else:
        all_files = []

    for path in all_files:
        if path.name in IGNORED_NAMES or path.name.startswith("."):
            continue

        rel_from_files = path.relative_to(FILES_DIR).as_posix()
        rel_from_root = path.relative_to(ROOT).as_posix()
        folder = path.parent.relative_to(FILES_DIR).as_posix()
        if folder == ".":
            folder = ""

        # Prefer clean folder slug for SKILL.md inside a dedicated folder
        if path.name.lower() == "skill.md" and folder:
            base_id = slugify(folder)
        else:
            base_id = slugify(rel_from_files)

        item_id = base_id
        suffix = 2
        while item_id in used_ids:
            item_id = f"{base_id}-{suffix}"
            suffix += 1
        used_ids.add(item_id)

        ext = path.suffix.lower()
        is_text = ext in TEXT_EXTENSIONS
        fm: dict[str, str] = {}
        heading = ""

        if is_text and ext in {".md", ".markdown"}:
            try:
                content = path.read_text(encoding="utf-8")
                fm, body = parse_frontmatter(content)
                heading = extract_markdown_heading(body)
            except UnicodeDecodeError:
                is_text = False

        override = (
            item_overrides.get(rel_from_files)
            or item_overrides.get(rel_from_root)
            or item_overrides.get(item_id)
            or {}
        )
        if override.get("hidden"):
            continue

        default_title = override.get("title") or heading or fm.get("name") or path.name
        default_desc = override.get("description") or fm.get("description") or f"Datei aus {rel_from_root}"
        default_cat = override.get("category") or ("Agent Skill" if path.name.lower() == "skill.md" else "Datei")

        items.append(
            {
                "id": item_id,
                "filename": path.name,
                "folder": folder,
                "relPath": rel_from_files,
                "path": rel_from_root,
                "ext": ext.lstrip(".") or "file",
                "sizeBytes": path.stat().st_size,
                "isText": is_text,
                "title": default_title,
                "name": fm.get("name") or "",
                "description": default_desc,
                "category": default_cat,
                "tags": override.get("tags", []),
                "order": override.get("order", 100),
            }
        )

    items.sort(key=lambda item: (item["order"], item["relPath"].lower()))

    return {
        "generatedAt": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "site": {
            "title": site_meta.get("title", "QR-Download-Hub"),
            "subtitle": site_meta.get(
                "subtitle",
                "QR-Code scannen oder Datei direkt herunterladen.",
            ),
            "repoUrl": site_meta.get("repoUrl", ""),
        },
        "items": items,
    }


def main() -> None:
    catalog = build_catalog()
    OUTPUT_PATH.write_text(
        json.dumps(catalog, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"Generated {OUTPUT_PATH} with {len(catalog['items'])} item(s).")


if __name__ == "__main__":
    main()
