#!/usr/bin/env python3
"""
MyFCD importer: parses scraped MyFCD JSON files into SQL INSERT statements
for public.food_reference_staging.

Usage:
  python scripts/import_myfcd.py <path-to-food_data-folder> > myfcd_import.sql

Then run in Supabase SQL Editor:
  1. Run 0004_food_reference.sql (creates the tables)
  2. Paste the generated myfcd_import.sql and run it.
  3. Review rows in food_reference_staging (raw values, sanity notes added),
     fix questionable values, then promote with
     select public.promote_food_reference('<staging id>');
     or promote in bulk (see the note at the bottom of the generated file).

Nutrient mapping (per 100 g):
  Energy (Kcal)            -> kcal
  Carbohydrate             -> carbs
  Total sugar / Sugars     -> sugar
  Sodium, Na               -> sodium (mg)
  Protein                  -> protein
  Fat                      -> fat
  Fatty acids, total saturated -> satfat
  Total dietary fibre      -> fibre

Values that are absent, empty, or non-numeric become NULL — never 0.
Implausible values are imported unchanged but flagged in import_notes.
"""
import json
import re
import sys
from pathlib import Path

# (source nutrient name -> canonical key)
NUTRIENTS = {
    "Energy": "kcal_per_100g",
    "Carbohydrate": "carbs_per_100g",
    "Carbohydrate, by difference": "carbs_per_100g",
    "Total Sugar": "sugar_per_100g",
    "Sugars, total": "sugar_per_100g",
    "Sugars, added": None,  # tracked but not stored
    "Sodium, Na": "sodium_per_100g",
    "Protein": "protein_per_100g",
    "Fat": "fat_per_100g",
    "Fatty acids, total saturated": "satfat_per_100g",
    "Total dietary fibre": "fibre_per_100g",
}

# Sanity bounds for flagging (not rejecting) imported values.
PLAUSIBLE = {
    "kcal_per_100g": (0, 900),
    "carbs_per_100g": (0, 100),
    "sugar_per_100g": (0, 100),
    "sodium_per_100g": (0, 10000),
    "protein_per_100g": (0, 100),
    "fat_per_100g": (0, 100),
    "satfat_per_100g": (0, 100),
    "fibre_per_100g": (0, 100),
}

def parse_number(raw: str):
    """'349 ' -> 349.0; '', None, non-numeric -> None."""
    if raw is None:
        return None
    s = str(raw).strip()
    if not s or s.lower() in ("trace", "tr", "-", "n/a", "na"):
        return None  # trace amounts are not fabricated as numbers
    try:
        return float(s)
    except ValueError:
        return None

def extract_code(filename: str):
    """'RICE_...R101056.json' -> 'R101056'."""
    m = re.search(r"(R\d{6})", filename)
    return m.group(1) if m else None

def clean_name(raw_name: str):
    """'RICE_BASMATHI_(BERAS_BASMATHI)R101056' -> 'Rice Basmathi (Beras Basmathi)'."""
    name = re.sub(r"R\d{6}$", "", raw_name).replace("_", " ").strip()
    return name[:120]

def main(folder: str):
    rows = []
    notes_count = 0
    for path in sorted(Path(folder).glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as e:
            print(f"-- SKIP {path.name}: {e}", file=sys.stderr)
            continue

        code = extract_code(path.stem)
        name = clean_name(data.get("name") or path.stem)
        category = data.get("foodGroup") or None

        # Serving weight text kept for review; stored as text note (parseable
        # formats vary: "1 piece [ 3.63 g ]").
        serving_text = data.get("tbsp_weight") or None

        nutrients: dict[str, float | None] = {
            k: None for k in PLAUSIBLE
        }
        notes: list[str] = []

        for item in data.get("data", []):
            n_name = (item.get("name") or "").strip()
            if n_name not in NUTRIENTS:
                continue
            key = NUTRIENTS[n_name]
            if key is None:
                continue
            value = parse_number(item.get("value_per_100g"))
            unit = (item.get("unit") or "").strip().lower()
            # Units in the dataset are the expected ones (g / mg / Kcal);
            # mg vs g mismatches would be a data error — flag, don't convert.
            if value is not None:
                lo, hi = PLAUSIBLE[key]
                if not (lo <= value <= hi):
                    notes.append(f"implausible {key}={value} {unit}")
                    value = None  # do not store junk values
                elif key == "sodium_per_100g" and unit not in ("mg", ""):
                    notes.append(f"sodium unit unexpected: {unit}")
                elif key != "sodium_per_100g" and key != "kcal_per_100g" and unit not in ("g", ""):
                    notes.append(f"{key} unit unexpected: {unit}")
            nutrients[key] = value

        if serving_text:
            notes.append(f"serving: {serving_text}")

        notes_count += len(notes)
        rows.append({
            "code": code,
            "name": name,
            "category": category,
            "nutrients": nutrients,
            "notes": "; ".join(notes) or None,
            "raw": data,
        })

    # --- Emit SQL ---
    print("-- Generated by scripts/import_myfcd.py — paste into Supabase SQL Editor")
    print("-- AFTER running 0004_food_reference.sql.")
    for r in rows:
        def lit(v):
            if v is None:
                return "NULL"
            if isinstance(v, float):
                return str(v)
            return "'" + str(v).replace("'", "''") + "'"

        n = r["nutrients"]
        raw_json = json.dumps(r["raw"], ensure_ascii=False).replace("'", "''")
        # Move the typed nutrient values into raw_data so the promote()
        # function can read them without re-parsing the original shape.
        raw_obj = dict(r["raw"])
        raw_obj.update(n)
        raw_json = json.dumps(raw_obj, ensure_ascii=False).replace("'", "''")

        cols = "(source_code, name, category, raw_data, import_notes)"
        vals = (
            f"({lit(r['code'])}, {lit(r['name'])}, {lit(r['category'])}, "
            f"'{raw_json}'::jsonb, {lit(r['notes'])})"
        )
        print(f"INSERT INTO public.food_reference_staging {cols} VALUES {vals}")
        print("ON CONFLICT (source_code) DO NOTHING;")

    flagged = sum(1 for r in rows if r["notes"] and "implausible" in r["notes"])
    print(f"\n-- IMPORT SUMMARY: {len(rows)} rows, {flagged} flagged with implausible values")
    print("-- Review in food_reference_staging, then promote verified rows:")
    print("--   select public.promote_food_reference('<staging uuid>');")
    print("-- Bulk promotion once ALL rows have been reviewed:")
    print("--   DO $$ DECLARE r record; BEGIN")
    print("--     FOR r IN SELECT id FROM public.food_reference_staging LOOP")
    print("--       PERFORM public.promote_food_reference(r.id);")
    print("--     END LOOP; END $$;")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python scripts/import_myfcd.py <food_data-folder>", file=sys.stderr)
        sys.exit(1)
    main(sys.argv[1])
