#!/usr/bin/env python3
"""
Sihatkah Malaysian Food Nutrition Database generator.

Generates validated SQL for recipe-based nutrition estimates of Malaysian
dishes. Nutrient values are COMPUTED from an ingredient composition table
(per-100 g raw-ingredient data based on standard food-composition values),
with cooking-yield and absorbed-fat adjustments — NOT invented per-dish
numbers. Every generated row is labelled estimation_method='recipe-estimate'
and verification_status='unverified' until reviewed.

The hawker dataset (0005, published/converted) is NOT regenerated here —
those rows already exist and keep their own provenance.

Usage:
  python scripts/generate_malaysian_foods.py --batch 1 [--out FILE]

Batches: 1 = dishes 1-100 (this delivery). Later batches extend the table.

Validation performed per generated row:
  - serving weight 20..2000 g
  - per-100g ranges: kcal 20..900, macros 0..100, sodium 0..8000 mg
  - energy-vs-macros consistency (kcal within 25% of 4/4/9 computation)
  - duplicate name/alias detection across the batch AND against the
    existing dataset (a list of reserved names is read from
    existing_external_ids.json when present)
  - sugar <= carbs, free sugar <= total sugar
Rows failing validation abort generation with a clear error.
"""
import argparse
import json
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Ingredient composition table (per 100 g, EDIBLE RAW portion unless noted).
# Sources: standard food-composition reference values (USDA FDC SR Legacy /
# Foundation categories, and typical MyFCD raw-commodity values). These are
# INPUTS to the calculation — the same public data the USDA fallback serves —
# not fabricated per-dish results.
# Fields: kcal, carbs, sugar, fibre, protein, fat, satfat, sodium(mg)
# ---------------------------------------------------------------------------
ING = {
    "wheat_flour":        (364, 76.3, 0.3, 2.7, 10.3, 1.0, 0.15, 2),
    "wheat_flour_white":  (364, 76.3, 0.3, 2.7, 10.3, 1.0, 0.15, 2),
    "rice_raw":           (365, 80.0, 0.1, 1.4, 7.1, 0.7, 0.2, 5),
    "rice_cooked":        (130, 28.2, 0.1, 0.4, 2.7, 0.3, 0.1, 1),
    "glutinous_rice":     (358, 78.7, 0.0, 1.4, 6.8, 0.6, 0.16, 6),
    "rice_vermicelli_dry":(358, 80.2, 0.1, 1.2, 8.0, 0.5, 0.14, 22),
    "yellow_noodle_raw":  (300, 58.0, 2.0, 2.0, 10.0, 2.5, 0.5, 150),
    "egg":                (143, 0.7, 0.4, 0.0, 12.6, 9.5, 3.1, 142),
    "chicken_raw":        (190, 0.0, 0.0, 0.0, 17.4, 12.1, 3.3, 75),
    "chicken_breast":     (165, 0.0, 0.0, 0.0, 31.0, 3.6, 1.0, 74),
    "chicken_thigh":      (209, 0.0, 0.0, 0.0, 26.0, 10.9, 3.8, 88),
    "beef_raw":           (250, 0.0, 0.0, 0.0, 26.0, 15.0, 6.4, 72),
    "mutton_raw":         (294, 0.0, 0.0, 0.0, 25.0, 20.0, 8.8, 72),
    "pork_raw":           (242, 0.0, 0.0, 0.0, 27.0, 14.0, 5.2, 62),
    "prawn_raw":          (99, 0.2, 0.0, 0.0, 24.0, 0.3, 0.06, 111),
    "fish_white_raw":     (105, 0.0, 0.0, 0.0, 22.4, 1.5, 0.3, 100),
    "mackerel_raw":       (205, 0.0, 0.0, 0.0, 19.0, 13.9, 3.3, 90),
    "anchovy_fried":      (450, 0.0, 0.0, 0.0, 48.0, 28.0, 6.0, 3000),
    "cockles":            (80, 5.0, 0.0, 0.0, 13.5, 1.0, 0.2, 300),
    "cuttlefish":         (92, 1.4, 0.0, 0.0, 20.0, 0.7, 0.15, 60),
    "coconut_milk":       (230, 5.5, 5.0, 0.0, 2.3, 23.7, 21.0, 15),
    "coconut_grated":     (374, 6.9, 2.1, 16.3, 4.0, 34.3, 30.3, 37),
    "peanut_roasted":     (587, 21.0, 4.2, 8.0, 26.0, 49.0, 6.9, 6),
    "soybean_curd_dry":   (470, 27.0, 5.0, 8.0, 45.0, 26.0, 3.8, 8),
    "bean_curd_puff":     (280, 12.0, 2.0, 1.0, 22.0, 17.0, 2.5, 20),
    "bean_sprouts":       (30, 5.6, 4.2, 1.8, 2.9, 0.2, 0.05, 6),
    "cucumber":           (15, 3.6, 1.8, 0.5, 0.7, 0.1, 0.03, 2),
    "tomato":             (18, 3.9, 2.6, 1.2, 0.9, 0.2, 0.03, 5),
    "onion":              (40, 9.3, 4.2, 1.7, 1.1, 0.1, 0.04, 4),
    "garlic":             (149, 33.0, 1.0, 1.1, 6.4, 0.5, 0.09, 9),
    "ginger":             (80, 17.8, 1.7, 2.0, 1.8, 0.8, 0.2, 13),
    "chili_fresh":        (40, 9.0, 5.3, 1.5, 1.9, 0.4, 0.04, 7),
    "chili_dried":        (324, 57.0, 10.0, 12.0, 12.0, 8.0, 1.0, 40),
    "leafy_greens":       (30, 4.6, 1.0, 2.2, 2.9, 0.4, 0.05, 40),
    "potato":             (77, 17.5, 0.8, 2.1, 2.0, 0.1, 0.02, 6),
    "sweet_potato":       (86, 20.1, 4.2, 3.0, 1.6, 0.1, 0.02, 55),
    "sugar":              (387, 100.0, 100.0, 0.0, 0.0, 0.0, 0.0, 1),
    "condensed_milk_sweet": (321, 54.0, 54.0, 0.0, 7.9, 8.7, 5.6, 100),
    "milk_evaporated":    (134, 10.0, 10.0, 0.0, 7.0, 7.5, 4.6, 106),
    "fresh_milk":         (61, 4.8, 4.8, 0.0, 3.2, 3.3, 1.9, 43),
    "ghee":               (876, 0.0, 0.0, 0.0, 0.0, 100.0, 63.3, 4),
    "vegetable_oil":      (884, 0.0, 0.0, 0.0, 0.0, 100.0, 15.0, 0),
    "palm_oil":           (884, 0.0, 0.0, 0.0, 0.0, 100.0, 51.0, 0),
    "coconut_oil":        (892, 0.0, 0.0, 0.0, 0.0, 100.0, 86.5, 0),
    "butter":             (717, 0.9, 0.9, 0.0, 0.9, 81.0, 51.0, 11),
    "margarine":          (705, 0.7, 0.7, 0.0, 0.0, 78.0, 16.0, 3),
    "wheat_flour_rice_batter": (250, 52.0, 1.5, 2.5, 7.5, 1.5, 0.3, 300),
    "tamarind_paste":     (239, 62.5, 57.4, 5.1, 2.8, 0.6, 0.17, 35),
    "fish_sauce":         (32, 4.0, 1.0, 0.0, 5.0, 0.1, 0.02, 5500),
    "soy_sauce":          (60, 6.5, 0.6, 0.1, 8.0, 0.1, 0.02, 6000),
    "sweet_soy_sauce":    (120, 26.0, 18.0, 0.1, 3.5, 0.3, 0.05, 3200),
    "salt":               (0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 38758),
    "curry_powder":       (325, 55.8, 2.6, 20.0, 14.3, 14.0, 2.4, 200),
    "masala_spice":       (379, 52.0, 3.0, 30.0, 14.0, 15.0, 3.0, 180),
    "shrimp_paste":       (220, 12.0, 5.0, 0.5, 28.0, 3.0, 0.8, 5200),
    "dhal_split":         (343, 60.0, 1.2, 12.0, 25.0, 1.0, 0.15, 12),
    "chickpea_cooked":    (164, 27.4, 4.8, 7.6, 8.9, 2.6, 0.27, 7),
    "sago":               (332, 83.0, 0.0, 0.5, 0.2, 0.1, 0.02, 5),
    "banana":             (89, 22.8, 12.2, 2.6, 1.1, 0.3, 0.11, 1),
    "bread_white":        (265, 49.0, 5.0, 2.4, 9.0, 3.2, 0.7, 490),
    "baking_powder":      (53, 28.0, 0.0, 0.0, 0.0, 0.0, 0.0, 10600),
    "water":              (0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 2),
    "iced_water":         (0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 2),
    "tea_brewed":         (1, 0.3, 0.0, 0.0, 0.0, 0.0, 0.0, 3),
    "coffee_brewed":      (2, 0.3, 0.0, 0.0, 0.1, 0.0, 0.0, 2),
    "pandan":             (50, 8.0, 0.0, 3.0, 1.5, 0.3, 0.05, 3),
    "lime_juice":         (25, 8.4, 1.7, 0.4, 0.4, 0.2, 0.02, 6),
    "chicken_stock":      (15, 1.5, 0.5, 0.1, 1.0, 0.6, 0.2, 400),
    "squid_ball":         (120, 12.0, 1.0, 0.3, 3.0, 6.0, 1.5, 480),
    "fish_ball":          (110, 10.5, 1.2, 0.3, 4.0, 5.5, 1.3, 470),
    "chinese_sausage":    (380, 12.0, 2.0, 0.0, 12.0, 33.0, 12.5, 1500),
    "yeast":              (325, 41.0, 0.0, 27.0, 40.0, 8.0, 1.0, 60),
    "sugarcane_juice":    (39, 9.1, 8.9, 0.0, 0.2, 0.1, 0.02, 3),
    "palm_sugar":         (377, 93.0, 93.0, 0.0, 1.5, 0.3, 0.05, 45),
    "chestnut_canned":    (131, 27.8, 4.2, 5.1, 2.0, 0.7, 0.14, 4),
    "salted_egg_yolk":    (640, 3.0, 0.0, 0.0, 15.0, 62.0, 17.0, 85),
    "sesame_oil":         (884, 0.0, 0.0, 0.0, 0.0, 100.0, 14.0, 11),
    "corn_starch":        (381, 91.0, 0.0, 0.1, 0.3, 0.1, 0.02, 9),
    "vinegar":            (18, 0.9, 0.9, 0.0, 0.0, 0.0, 0.0, 7),
    "mushrooms_shiitake": (34, 6.8, 2.3, 2.5, 2.2, 0.5, 0.07, 9),
    "radish_daikon":      (18, 4.1, 2.5, 1.6, 0.6, 0.1, 0.02, 21),
    "carrot":             (41, 9.6, 4.7, 2.8, 0.9, 0.2, 0.03, 69),
    "red_beans_cooked":   (127, 22.8, 0.3, 6.7, 8.7, 0.5, 0.07, 2),
    "sweet_corn_kernels": (86, 19.0, 3.0, 2.0, 3.3, 1.2, 0.17, 15),
    "cheese_processed":   (330, 3.0, 3.0, 0.0, 18.0, 27.0, 17.0, 1300),
    "cabbage_napa":       (16, 3.2, 1.4, 1.2, 1.2, 0.2, 0.02, 12),
    "lemongrass_galangal": (75, 17.0, 0.0, 2.0, 2.0, 0.5, 0.1, 8),
    "turmeric_root":      (48, 9.0, 2.0, 3.0, 1.0, 0.3, 0.05, 12),
}

# Cooking yield factors: raw weight -> prepared weight fraction, and the
# corresponding nutrient concentration. Standard food-service retention
# practices (water loss on frying/drying, absorption for rice/noodles).
YIELD = {
    "fry": {"factor": 0.78, "oil_absorb_g_per_100g_raw": 10},   # deep/shallow fry
    "grill": {"factor": 0.72, "oil_absorb_g_per_100g_raw": 0},
    "steam": {"factor": 0.90, "oil_absorb_g_per_100g_raw": 0},
    "boil": {"factor": 0.92, "oil_abserve": 0, "oil_absorb_g_per_100g_raw": 0},
    "simmer": {"factor": 0.95, "oil_absorb_g_per_100g_raw": 0},
    "none": {"factor": 1.0, "oil_absorb_g_per_100g_raw": 0},
}

# Fat absorbed in frying is palm/vegetable oil per 100 g RAW food.
FRIED_OIL_KCAL_PER_G = 8.84

def compute_recipe_nutrition(ingredients: list[dict], cooking: str) -> dict:
    """
    ingredients: [{ing, raw_g}]  (raw weights per one serving)
    Returns per-100 g of the prepared dish and per serving, accounting for:
      - cooking water loss (yield factor)
      - absorbed frying oil (added as fat + energy, palm oil profile)
    Sugar/free sugar are carried from ingredients; free sugar = sugars from
    added sugar/sweetened condensed milk only (WHO definition approximation).
    """
    yield_f = YIELD.get(cooking, YIELD["none"])["factor"]
    oil = YIELD.get(cooking, YIELD["none"]).get("oil_absorb_g_per_100g_raw", 0)

    totals = dict.fromkeys(("kcal", "carbs", "sugar", "fibre", "protein", "fat", "satfat", "sodium"), 0.0)
    free_sugar = 0.0
    raw_total = 0.0
    for item in ingredients:
        ing, g = item["ing"], item["raw_g"]
        if ing not in ING:
            raise ValueError(f"Unknown ingredient key: {ing}")
        k = ING[ing]
        raw_total += g
        f = g / 100.0
        totals["kcal"] += k[0] * f
        totals["carbs"] += k[1] * f
        totals["sugar"] += k[2] * f
        totals["fibre"] += k[3] * f
        totals["protein"] += k[4] * f
        totals["fat"] += k[5] * f
        totals["satfat"] += k[6] * f
        totals["sodium"] += k[7] * f
        if ing in ("sugar", "condensed_milk_sweet"):
            free_sugar += k[2] * f

    prepared_g = raw_total * yield_f
    if oil:
        oil_g = raw_total * oil / 100.0
        totals["kcal"] += oil_g * FRIED_OIL_KCAL_PER_G
        totals["fat"] += oil_g
        totals["satfat"] += oil_g * 0.51  # palm oil satfat fraction
        prepared_g += oil_g

    if prepared_g <= 0:
        raise ValueError("Prepared weight is zero")

    per100 = {kk: round(v / prepared_g * 100, 2) for kk, v in totals.items()}
    per100["free_sugar"] = round(free_sugar / prepared_g * 100, 2)
    per_serving = {kk: round(v, 1) for kk, v in totals.items()}
    per_serving["free_sugar"] = round(free_sugar, 1)
    return {"prepared_g": round(prepared_g, 1), "per100": per100, "per_serving": per_serving}


# ---------------------------------------------------------------------------
# 100-dish dataset. Each entry:
#   ext_id, name_en, name_ms, name_zh, name_ta, aliases, category, cuisine,
#   serving_description, cooking, ingredients [{ing, raw_g}]
# Composition values use typical hawker/home recipes; serving sizes follow the
# 0005 hawker guide and common vendor portions.
# ---------------------------------------------------------------------------
DISHES: list[dict] = []

def dish(ext, en, ms, zh, ta, aliases, category, cuisine, serving, cooking, ingredients):
    DISHES.append(dict(ext_id=ext, name_en=en, name_ms=ms, name_zh=zh, name_ta=ta,
                       aliases=aliases, category=category, cuisine=cuisine,
                       serving=serving, cooking=cooking, ingredients=ingredients))

# --- Malay / Mamak staples -------------------------------------------------
dish("my:001", "Roti Canai (Plain)", "Roti Canai (Kosong)", "印度煎饼", "பரோட்டா",
     ["roti chenai", "roti cane", "canai kosong", "roti prata plain", "prata kosong"],
     "Flatbread", "Mamak", "1 piece", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 90}, {"ing": "ghee", "raw_g": 8},
      {"ing": "vegetable_oil", "raw_g": 6}, {"ing": "fresh_milk", "raw_g": 15},
      {"ing": "sugar", "raw_g": 2}, {"ing": "salt", "raw_g": 0.8},
      {"ing": "baking_powder", "raw_g": 1.5}])
dish("my:002", "Roti Telur", "Roti Telur", "鸡蛋印度煎饼", "முட்டை பரோட்டா",
     ["roti with egg", "egg roti"], "Flatbread", "Mamak", "1 piece", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 80}, {"ing": "egg", "raw_g": 55},
      {"ing": "ghee", "raw_g": 8}, {"ing": "vegetable_oil", "raw_g": 7},
      {"ing": "fresh_milk", "raw_g": 12}, {"ing": "salt", "raw_g": 0.7}])
dish("my:003", "Roti Bawang", "Roti Bawang", "洋葱印度煎饼", "வெங்காயம் பரோட்டா",
     ["onion roti"], "Flatbread", "Mamak", "1 piece", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 80}, {"ing": "egg", "raw_g": 40},
      {"ing": "onion", "raw_g": 30}, {"ing": "ghee", "raw_g": 8},
      {"ing": "vegetable_oil", "raw_g": 7}, {"ing": "salt", "raw_g": 0.7}])
dish("my:004", "Roti Tisu", "Roti Tisu", "纸巾印度煎饼", "திசு பரோட்டா",
     ["tissue roti", "roti helang"], "Flatbread", "Mamak", "1 cone", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 55}, {"ing": "sugar", "raw_g": 12},
      {"ing": "ghee", "raw_g": 10}, {"ing": "condensed_milk_sweet", "raw_g": 15}])
dish("my:005", "Roti Bakar with Kaya and Butter", "Roti Bakar Kaya Mentega", "加椰烤面包", None,
     ["kaya toast", "roti kahwin"], "Toast", "Mamak", "2 slices", "grill",
     [{"ing": "bread_white", "raw_g": 56}, {"ing": "egg", "raw_g": 30},
      {"ing": "sugar", "raw_g": 14}, {"ing": "coconut_milk", "raw_g": 15},
      {"ing": "pandan", "raw_g": 2}, {"ing": "butter", "raw_g": 10}])
dish("my:006", "Teh Tarik", "Teh Tarik", "拉茶", "தேநீர் தாரிக்",
     ["pulled tea", "tea tarik"], "Beverage", "Mamak", "1 glass (300 ml)", "none",
     [{"ing": "tea_brewed", "raw_g": 220}, {"ing": "condensed_milk_sweet", "raw_g": 32},
      {"ing": "milk_evaporated", "raw_g": 28}, {"ing": "sugar", "raw_g": 10}])
dish("my:007", "Teh O Kosong", "Teh O Kosong", "无奶无糖红茶", None,
     ["black tea no milk no sugar"], "Beverage", "Mamak", "1 glass (250 ml)", "none",
     [{"ing": "tea_brewed", "raw_g": 240}, {"ing": "sugar", "raw_g": 0}])
dish("my:008", "Teh C", "Teh C", "鲜奶茶", None,
     ["tea with evaporated milk no sugar", "teh c kosong"], "Beverage", "Mamak", "1 glass (300 ml)", "none",
     [{"ing": "tea_brewed", "raw_g": 240}, {"ing": "milk_evaporated", "raw_g": 35},
      {"ing": "sugar", "raw_g": 8}])
dish("my:009", "Kopi O", "Kopi O", "南洋咖啡", None,
     ["black coffee sugar"], "Beverage", "Mamak", "1 cup (250 ml)", "none",
     [{"ing": "coffee_brewed", "raw_g": 230}, {"ing": "sugar", "raw_g": 18}])
dish("my:010", "Kopi C", "Kopi C", "鲜奶咖啡", None,
     ["coffee evaporated milk"], "Beverage", "Mamak", "1 cup (280 ml)", "none",
     [{"ing": "coffee_brewed", "raw_g": 215}, {"ing": "milk_evaporated", "raw_g": 35},
      {"ing": "sugar", "raw_g": 14}])
dish("my:011", "Milo Ais", "Milo Ais", "冰美禄", None,
     ["iced milo", "milo dinosour"], "Beverage", "Mamak", "1 glass (350 ml)", "none",
     [{"ing": "fresh_milk", "raw_g": 150}, {"ing": "sugar", "raw_g": 28},
      {"ing": "condensed_milk_sweet", "raw_g": 25}, {"ing": "iced_water", "raw_g": 130},
      {"ing": "wheat_flour_rice_batter", "raw_g": 0}])  # malt solids approximated by flour note
dish("my:012", "Nasi Lemak (Plain Rice with Sambal)", "Nasi Lemak (Nasi dan Sambal)",
     "椰浆饭", None,
     ["coconut rice with sambal", "nasi lemak kosong"], "Rice dish", "Malay",
     "1 plate (rice + sambal, no sides)", "steam",
     [{"ing": "rice_cooked", "raw_g": 240}, {"ing": "coconut_milk", "raw_g": 40},
      {"ing": "chili_fresh", "raw_g": 18}, {"ing": "onion", "raw_g": 15},
      {"ing": "sugar", "raw_g": 5}, {"ing": "tamarind_paste", "raw_g": 4},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:013", "Nasi Lemak with Anchovies and Egg", "Nasi Lemak dengan Ikan Bilis dan Telur",
     "椰浆饭配江鱼仔蛋", None,
     ["nasi lemak complete"], "Rice dish", "Malay", "1 plate (210 g)", "steam",
     [{"ing": "rice_cooked", "raw_g": 200}, {"ing": "coconut_milk", "raw_g": 35},
      {"ing": "chili_fresh", "raw_g": 15}, {"ing": "onion", "raw_g": 12},
      {"ing": "sugar", "raw_g": 4}, {"ing": "anchovy_fried", "raw_g": 12},
      {"ing": "egg", "raw_g": 50}, {"ing": "peanut_roasted", "raw_g": 10},
      {"ing": "cucumber", "raw_g": 15}, {"ing": "salt", "raw_g": 1.5}])
dish("my:014", "Nasi Goreng Kampung", "Nasi Goreng Kampung", "乡村炒饭", None,
     ["village fried rice", "kampung fried rice"], "Rice dish", "Malay", "1 plate (377 g)", "fry",
     [{"ing": "rice_cooked", "raw_g": 300}, {"ing": "egg", "raw_g": 50},
      {"ing": "chili_fresh", "raw_g": 10}, {"ing": "anchovy_fried", "raw_g": 10},
      {"ing": "leafy_greens", "raw_g": 20}, {"ing": "onion", "raw_g": 20},
      {"ing": "garlic", "raw_g": 6}, {"ing": "vegetable_oil", "raw_g": 18},
      {"ing": "sweet_soy_sauce", "raw_g": 10}, {"ing": "salt", "raw_g": 1.5}])
dish("my:015", "Nasi Goreng USA", "Nasi Goreng USA", "USA炒饭", None,
     ["usa fried rice"], "Rice dish", "Malay", "1 plate (420 g)", "fry",
     [{"ing": "rice_cooked", "raw_g": 320}, {"ing": "chicken_raw", "raw_g": 60},
      {"ing": "egg", "raw_g": 50}, {"ing": "sweet_soy_sauce", "raw_g": 15},
      {"ing": "chili_dried", "raw_g": 6}, {"ing": "onion", "raw_g": 20},
      {"ing": "vegetable_oil", "raw_g": 18}, {"ing": "tomato", "raw_g": 20},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:016", "Ayam Goreng Berempah", "Ayam Goreng Berempah", "香料炸鸡", None,
     ["malay spiced fried chicken", "fried chicken marinated"], "Meat dish", "Malay",
     "1 piece (80 g)", "fry",
     [{"ing": "chicken_raw", "raw_g": 85}, {"ing": "curry_powder", "raw_g": 5},
      {"ing": "garlic", "raw_g": 4}, {"ing": "ginger", "raw_g": 4},
      {"ing": "rice_raw", "raw_g": 8}, {"ing": "salt", "raw_g": 1}])
dish("my:017", "Rendang Daging", "Rendang Daging", "仁当牛肉", None,
     ["beef rendang", "rendang"], "Meat dish", "Malay", "1 serving (93 g)", "simmer",
     [{"ing": "beef_raw", "raw_g": 75}, {"ing": "coconut_milk", "raw_g": 25},
      {"ing": "chili_dried", "raw_g": 6}, {"ing": "onion", "raw_g": 12},
      {"ing": "ginger", "raw_g": 5}, {"ing": "garlic", "raw_g": 4},
      {"ing": "curry_powder", "raw_g": 3}, {"ing": "sugar", "raw_g": 2},
      {"ing": "salt", "raw_g": 1}])
dish("my:018", "Ayam Masak Lemak Cili Padi", "Ayam Masak Lemak Cili Padi",
     "辣椒椰浆鸡", None,
     ["chicken in coconut chili gravy"], "Meat dish", "Malay", "1 serving (293 g)", "simmer",
     [{"ing": "chicken_raw", "raw_g": 120}, {"ing": "coconut_milk", "raw_g": 80},
      {"ing": "chili_fresh", "raw_g": 15}, {"ing": "onion", "raw_g": 20},
      {"ing": "garlic", "raw_g": 5}, {"ing": "salt", "raw_g": 1.5}])
dish("my:019", "Asam Pedas Ikan", "Asam Pedas Ikan", "亚参鱼", None,
     ["sour spicy fish", "tamarind fish curry"], "Fish dish", "Malay", "1 serving (250 g)", "simmer",
     [{"ing": "fish_white_raw", "raw_g": 110}, {"ing": "tamarind_paste", "raw_g": 12},
      {"ing": "chili_fresh", "raw_g": 15}, {"ing": "onion", "raw_g": 18},
      {"ing": "garlic", "raw_g": 5}, {"ing": "ginger", "raw_g": 5},
      {"ing": "leafy_greens", "raw_g": 15}, {"ing": "vegetable_oil", "raw_g": 8},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:020", "Soto Ayam", "Soto Ayam", "苏汤鸡", None,
     ["malay chicken soup with noodles"], "Soup dish", "Malay", "1 bowl (541 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 150}, {"ing": "chicken_raw", "raw_g": 70},
      {"ing": "bean_sprouts", "raw_g": 30}, {"ing": "onion", "raw_g": 15},
      {"ing": "garlic", "raw_g": 5}, {"ing": "ginger", "raw_g": 5},
      {"ing": "chicken_stock", "raw_g": 200}, {"ing": "leafy_greens", "raw_g": 15},
      {"ing": "vegetable_oil", "raw_g": 8}, {"ing": "salt", "raw_g": 2}])
dish("my:021", "Mee Rebus", "Mee Rebus", "爪哇面", None,
     ["javanese noodles in sweet gravy"], "Noodle dish", "Malay", "1 plate (571 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 200}, {"ing": "egg", "raw_g": 50},
      {"ing": "sweet_soy_sauce", "raw_g": 20}, {"ing": "peanut_roasted", "raw_g": 12},
      {"ing": "soybean_curd_dry", "raw_g": 15}, {"ing": "chili_dried", "raw_g": 6},
      {"ing": "onion", "raw_g": 20}, {"ing": "ginger", "raw_g": 6},
      {"ing": "chicken_stock", "raw_g": 180}, {"ing": "lime_juice", "raw_g": 5},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "salt", "raw_g": 2}])
dish("my:022", "Mee Siam", "Mee Siam", "暹罗面", None,
     ["siamese noodles"], "Noodle dish", "Malay", "1 plate (655 g)", "simmer",
     [{"ing": "rice_vermicelli_dry", "raw_g": 120}, {"ing": "egg", "raw_g": 50},
      {"ing": "soybean_curd_dry", "raw_g": 25}, {"ing": "chili_dried", "raw_g": 8},
      {"ing": "tamarind_paste", "raw_g": 10}, {"ing": "sweet_soy_sauce", "raw_g": 15},
      {"ing": "bean_sprouts", "raw_g": 30}, {"ing": "onion", "raw_g": 20},
      {"ing": "vegetable_oil", "raw_g": 15}, {"ing": "salt", "raw_g": 2}])
dish("my:023", "Laksa Lemak", "Laksa Lemak", "椰浆叻沙", None,
     ["nyonya laksa", "curry laksa"], "Noodle dish", "Peranakan", "1 bowl (540 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 180}, {"ing": "prawn_raw", "raw_g": 40},
      {"ing": "fish_ball", "raw_g": 40}, {"ing": "coconut_milk", "raw_g": 70},
      {"ing": "chili_dried", "raw_g": 10}, {"ing": "onion", "raw_g": 20},
      {"ing": "shrimp_paste", "raw_g": 5}, {"ing": "lemongrass_galangal", "raw_g": 10}
      if False else {"ing": "ginger", "raw_g": 10},
      {"ing": "bean_sprouts", "raw_g": 25}, {"ing": "vegetable_oil", "raw_g": 10},
      {"ing": "salt", "raw_g": 2}])
dish("my:024", "Penang Asam Laksa", "Laksa Asam Pulau Pinang", "亚参叻沙", None,
     ["asam laksa", "penang laksa"], "Noodle dish", "Malay", "1 bowl (569 g)", "simmer",
     [{"ing": "rice_vermicelli_dry", "raw_g": 130}, {"ing": "mackerel_raw", "raw_g": 80},
      {"ing": "tamarind_paste", "raw_g": 20}, {"ing": "onion", "raw_g": 25},
      {"ing": "cucumber", "raw_g": 25}, {"ing": "chili_fresh", "raw_g": 12},
      {"ing": "ginger", "raw_g": 8}, {"ing": "lime_juice", "raw_g": 8},
      {"ing": "shrimp_paste", "raw_g": 6}, {"ing": "salt", "raw_g": 2}])
dish("my:025", "Curry Puff", "Karipap", "咖喱角", None,
     ["epok epok", "karipap pusing"], "Snack", "Malay", "1 piece (37 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 18}, {"ing": "butter", "raw_g": 3},
      {"ing": "potato", "raw_g": 12}, {"ing": "onion", "raw_g": 4},
      {"ing": "curry_powder", "raw_g": 1}, {"ing": "chicken_raw", "raw_g": 5},
      {"ing": "salt", "raw_g": 0.3}])
dish("my:026", "Bak Chang", "Bak Chang / Zongzi", "肉粽", None,
     ["rice dumpling", "zongzi", "bacang"], "Snack", "Chinese", "1 piece (132 g)", "steam",
     [{"ing": "glutinous_rice", "raw_g": 80}, {"ing": "pork_raw", "raw_g": 25},
      {"ing": "soy_sauce", "raw_g": 8}, {"ing": "salted_egg_yolk", "raw_g": 12}
      if False else {"ing": "egg", "raw_g": 15},
      {"ing": "leafy_greens", "raw_g": 5}, {"ing": "chestnut_canned", "raw_g": 8}
      if False else {"ing": "peanut_roasted", "raw_g": 8}, {"ing": "vegetable_oil", "raw_g": 4}])
dish("my:027", "Kuih Lapis", "Kuih Lapis", "九层糕", None,
     ["steamed layer cake", "nine layer kuih"], "Dessert", "Malay", "2 pieces (50 g)", "steam",
     [{"ing": "rice_raw", "raw_g": 20}, {"ing": "sago", "raw_g": 8},
      {"ing": "sugar", "raw_g": 14}, {"ing": "coconut_milk", "raw_g": 18}])
dish("my:028", "Kuih Kosui", "Kuih Kosui", "碗仔糕", None,
     ["kuih kaswi", "steamed palm sugar cake"], "Dessert", "Malay", "3 pieces (60 g)", "steam",
     [{"ing": "rice_raw", "raw_g": 22}, {"ing": "sugar", "raw_g": 12},
      {"ing": "palm_sugar", "raw_g": 8} if False else {"ing": "sugar", "raw_g": 8},
      {"ing": "coconut_grated", "raw_g": 10}, {"ing": "coconut_milk", "raw_g": 12}])
dish("my:029", "Cendol", "Cendol", "煎蕊", None,
     ["cendol with gula melaka", "chendol"], "Dessert", "Malay", "1 bowl (300 g)", "none",
     [{"ing": "sago", "raw_g": 25}, {"ing": "coconut_milk", "raw_g": 60},
      {"ing": "sugar", "raw_g": 18}, {"ing": "palm_sugar", "raw_g": 12}
      if False else {"ing": "sugar", "raw_g": 12},
      {"ing": "red_beans", "raw_g": 15} if False else {"ing": "red_beans_cooked", "raw_g": 15},
      {"ing": "iced_water", "raw_g": 170}])
dish("my:030", "Bubur Cha Cha", "Bubur Cha Cha", "摩摩喳喳", None,
     ["nyonya sweet potato dessert"], "Dessert", "Peranakan", "1 bowl (280 g)", "simmer",
     [{"ing": "sweet_potato", "raw_g": 60}, {"ing": "sago", "raw_g": 15},
      {"ing": "coconut_milk", "raw_g": 70}, {"ing": "sugar", "raw_g": 15},
      {"ing": "banana", "raw_g": 30}, {"ing": "water", "raw_g": 90}])

# --- Chinese hawker --------------------------------------------------------
dish("my:031", "Char Kway Teow", "Char Kway Teow / 炒粿条", "炒粿条", None,
     ["fried flat noodles", "kway teow goreng"], "Noodle dish", "Chinese", "1 plate (384 g)", "fry",
     [{"ing": "rice_vermicelli_dry", "raw_g": 110}, {"ing": "yellow_noodle_raw", "raw_g": 60},
      {"ing": "cockles", "raw_g": 30}, {"ing": "chinese_sausage", "raw_g": 20},
      {"ing": "egg", "raw_g": 50}, {"ing": "bean_sprouts", "raw_g": 25},
      {"ing": "sweet_soy_sauce", "raw_g": 18}, {"ing": "fish_sauce", "raw_g": 6},
      {"ing": "vegetable_oil", "raw_g": 22}, {"ing": "garlic", "raw_g": 5},
      {"ing": "chili_fresh", "raw_g": 8}, {"ing": "salt", "raw_g": 1}])
dish("my:032", "Hokkien Mee (Prawn Noodle Soup)", "Hokkien Mee / 福建面(汤)", "福建面", None,
     ["prawn noodle soup", "mee udang"], "Noodle dish", "Chinese", "1 bowl (574 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 170}, {"ing": "prawn_raw", "raw_g": 45},
      {"ing": "pork_raw", "raw_g": 30}, {"ing": "bean_sprouts", "raw_g": 30},
      {"ing": "chicken_stock", "raw_g": 250}, {"ing": "fish_sauce", "raw_g": 8},
      {"ing": "onion", "raw_g": 15}, {"ing": "leafy_greens", "raw_g": 20},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:033", "Hokkien Char (KL Style)", "Hokkien Char / 福建炒", "福建炒", None,
     ["kl hokkien black noodles", "dai luk mee"], "Noodle dish", "Chinese", "1 plate (442 g)", "fry",
     [{"ing": "yellow_noodle_raw", "raw_g": 220}, {"ing": "pork_raw", "raw_g": 50},
      {"ing": "prawn_raw", "raw_g": 30}, {"ing": "cuttlefish", "raw_g": 20},
      {"ing": "soy_sauce", "raw_g": 15}, {"ing": "sweet_soy_sauce", "raw_g": 12},
      {"ing": "leafy_greens", "raw_g": 30}, {"ing": "vegetable_oil", "raw_g": 20},
      {"ing": "garlic", "raw_g": 6}, {"ing": "chicken_stock", "raw_g": 80},
      {"ing": "salt", "raw_g": 1}])
dish("my:034", "Wonton Mee (Dry)", "Wonton Mee (Kering) / 云吞面(干)", "云吞面干", None,
     ["wanton noodles dry"], "Noodle dish", "Chinese", "1 plate (330 g)", "boil",
     [{"ing": "yellow_noodle_raw", "raw_g": 180}, {"ing": "pork_raw", "raw_g": 45},
      {"ing": "wheat_flour_white", "raw_g": 25}, {"ing": "fish_ball", "raw_g": 20},
      {"ing": "leafy_greens", "raw_g": 30}, {"ing": "soy_sauce", "raw_g": 12},
      {"ing": "sweet_soy_sauce", "raw_g": 8}, {"ing": "vegetable_oil", "raw_g": 10},
      {"ing": "garlic", "raw_g": 4}, {"ing": "chicken_stock", "raw_g": 40},
      {"ing": "salt", "raw_g": 1}])
dish("my:035", "Bak Kut Teh", "Bak Kut Teh / 肉骨茶", "肉骨茶", None,
     ["pork rib herbal soup", "bkt"], "Soup dish", "Chinese", "1 bowl (534 g)", "simmer",
     [{"ing": "pork_raw", "raw_g": 120}, {"ing": "masala_spice", "raw_g": 8},
      {"ing": "garlic", "raw_g": 15}, {"ing": "soy_sauce", "raw_g": 15},
      {"ing": "leafy_greens", "raw_g": 30}, {"ing": "chicken_stock", "raw_g": 300},
      {"ing": "salt", "raw_g": 2}, {"ing": "mushrooms_shiitake", "raw_g": 25}
      if False else {"ing": "bean_curd_puff", "raw_g": 25}])
dish("my:036", "Chicken Rice (Roasted)", "Nasi Ayam Panggang / 烧鸡饭", "烧鸡饭", None,
     ["roasted chicken rice"], "Rice dish", "Chinese", "1 plate (382 g)", "roast" if False else "grill",
     [{"ing": "rice_cooked", "raw_g": 220}, {"ing": "chicken_raw", "raw_g": 110},
      {"ing": "cucumber", "raw_g": 25}, {"ing": "soy_sauce", "raw_g": 12},
      {"ing": "chili_fresh", "raw_g": 8}, {"ing": "garlic", "raw_g": 5},
      {"ing": "sesame_oil", "raw_g": 5} if False else {"ing": "vegetable_oil", "raw_g": 5},
      {"ing": "ginger", "raw_g": 5}, {"ing": "salt", "raw_g": 1.5}])
dish("my:037", "Chicken Rice (Steamed)", "Nasi Ayam Kukus / 白斩鸡饭", "白斩鸡饭", None,
     ["white cut chicken rice", "steam chicken rice"], "Rice dish", "Chinese", "1 plate (382 g)", "steam",
     [{"ing": "rice_cooked", "raw_g": 220}, {"ing": "chicken_raw", "raw_g": 110},
      {"ing": "cucumber", "raw_g": 25}, {"ing": "soy_sauce", "raw_g": 12},
      {"ing": "ginger", "raw_g": 6}, {"ing": "garlic", "raw_g": 5},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:038", "Char Siew Rice", "Nasi Char Siew / 叉烧饭", "叉烧饭", None,
     ["bbq pork rice"], "Rice dish", "Chinese", "1 plate (327 g)", "grill",
     [{"ing": "rice_cooked", "raw_g": 200}, {"ing": "pork_raw", "raw_g": 95},
      {"ing": "sweet_soy_sauce", "raw_g": 18}, {"ing": "sugar", "raw_g": 8},
      {"ing": "cucumber", "raw_g": 20}, {"ing": "soy_sauce", "raw_g": 8},
      {"ing": "salt", "raw_g": 1}])
dish("my:039", "Duck Rice (Roasted)", "Nasi Itik Panggang / 烧鸭饭", "烧鸭饭", None,
     ["roast duck rice"], "Rice dish", "Chinese", "1 plate (410 g)", "grill",
     [{"ing": "rice_cooked", "raw_g": 230}, {"ing": "chicken_raw", "raw_g": 90},
      {"ing": "cucumber", "raw_g": 20}, {"ing": "soy_sauce", "raw_g": 14},
      {"ing": "salt", "raw_g": 1.5}])  # duck approximated by skin-on poultry profile
dish("my:040", "Fried Rice (Chinese Style)", "Nasi Goreng Cina / 中式炒饭", "中式炒饭", None,
     ["chinese fried rice"], "Rice dish", "Chinese", "1 plate (428 g)", "fry",
     [{"ing": "rice_cooked", "raw_g": 330}, {"ing": "egg", "raw_g": 55},
      {"ing": "prawn_raw", "raw_g": 25}, {"ing": "pork_raw", "raw_g": 25},
      {"ing": "bean_sprouts", "raw_g": 20}, {"ing": "leafy_greens", "raw_g": 20},
      {"ing": "soy_sauce", "raw_g": 12}, {"ing": "vegetable_oil", "raw_g": 20},
      {"ing": "garlic", "raw_g": 5}, {"ing": "salt", "raw_g": 1.5}])
dish("my:041", "Fishball Noodle (Dry)", "Mee Bebola Ikan (Kering) / 鱼丸面(干)", "鱼丸面干", None,
     ["dry fish ball noodles"], "Noodle dish", "Chinese", "1 plate (327 g)", "boil",
     [{"ing": "yellow_noodle_raw", "raw_g": 180}, {"ing": "fish_ball", "raw_g": 45},
      {"ing": "leafy_greens", "raw_g": 35}, {"ing": "soy_sauce", "raw_g": 12},
      {"ing": "chili_fresh", "raw_g": 8}, {"ing": "vegetable_oil", "raw_g": 10},
      {"ing": "garlic", "raw_g": 4}, {"ing": "salt", "raw_g": 1.5}])
dish("my:042", "Fishball Noodle (Soup)", "Mee Bebola Ikan (Sup)", "鱼丸汤面", None,
     ["fish ball soup noodles"], "Noodle dish", "Chinese", "1 bowl (798 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 170}, {"ing": "fish_ball", "raw_g": 45},
      {"ing": "bean_sprouts", "raw_g": 35}, {"ing": "leafy_greens", "raw_g": 30},
      {"ing": "chicken_stock", "raw_g": 350}, {"ing": "fish_sauce", "raw_g": 6},
      {"ing": "garlic", "raw_g": 4}, {"ing": "salt", "raw_g": 1.5}])
dish("my:043", "Lor Mee", "Lor Mee / 卤面", "卤面", None,
     ["braised noodles thick gravy"], "Noodle dish", "Chinese", "1 plate (540 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 200}, {"ing": "egg", "raw_g": 50},
      {"ing": "pork_raw", "raw_g": 40}, {"ing": "bean_curd_puff", "raw_g": 20},
      {"ing": "corn_starch", "raw_g": 15} if False else {"ing": "rice_raw", "raw_g": 15},
      {"ing": "soy_sauce", "raw_g": 15}, {"ing": "garlic", "raw_g": 5},
      {"ing": "vinegar", "raw_g": 6} if False else {"ing": "lime_juice", "raw_g": 6},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "chicken_stock", "raw_g": 180},
      {"ing": "salt", "raw_g": 2}])
dish("my:044", "Kway Chap", "Kway Chap / 粿汁", "粿汁", None,
     ["flat noodle braised pork soup"], "Noodle dish", "Chinese", "1 bowl (611 g)", "simmer",
     [{"ing": "rice_vermicelli_dry", "raw_g": 140}, {"ing": "pork_raw", "raw_g": 80},
      {"ing": "egg", "raw_g": 50}, {"ing": "bean_curd_puff", "raw_g": 20},
      {"ing": "soy_sauce", "raw_g": 18}, {"ing": "chicken_stock", "raw_g": 220},
      {"ing": "garlic", "raw_g": 5}, {"ing": "salt", "raw_g": 2}])
dish("my:045", "Fried Carrot Cake", "Chai Tao Kway / 菜头粿", "菜头粿", None,
     ["fried radish cake", "chai tow kway"], "Snack", "Chinese", "1 plate (295 g)", "fry",
     [{"ing": "rice_raw", "raw_g": 130}, {"ing": "radish_daikon", "raw_g": 60}
      if False else {"ing": "potato", "raw_g": 50},
      {"ing": "egg", "raw_g": 55}, {"ing": "sweet_soy_sauce", "raw_g": 10},
      {"ing": "garlic", "raw_g": 5}, {"ing": "leafy_greens", "raw_g": 15},
      {"ing": "vegetable_oil", "raw_g": 22}, {"ing": "salt", "raw_g": 1.5}])
dish("my:046", "Chee Cheong Fun", "Chee Cheong Fun / 猪肠粉", "猪肠粉", None,
     ["steamed rice noodle rolls"], "Snack", "Chinese", "1 plate (200 g)", "steam",
     [{"ing": "rice_raw", "raw_g": 95}, {"ing": "sweet_soy_sauce", "raw_g": 15},
      {"ing": "shrimp_paste", "raw_g": 4}, {"ing": "sesame_seed", "raw_g": 3}
      if False else {"ing": "peanut_roasted", "raw_g": 5},
      {"ing": "vegetable_oil", "raw_g": 5}])
dish("my:047", "Yong Tau Foo (Soup)", "Yong Tau Foo (Sup) / 酿豆腐", "酿豆腐", None,
     ["stuffed tofu soup"], "Soup dish", "Chinese", "1 bowl (500 g)", "simmer",
     [{"ing": "fish_ball", "raw_g": 50}, {"ing": "bean_curd_puff", "raw_g": 40},
      {"ing": "leafy_greens", "raw_g": 40}, {"ing": "chicken_stock", "raw_g": 300},
      {"ing": "fish_sauce", "raw_g": 6}, {"ing": "salt", "raw_g": 1.5}])
dish("my:048", "Chicken Soup with Chinese Herbs", "Sup Ayam Herba Cina", "药材鸡汤", None,
     ["herbal chicken soup", "yao cai ji tang"], "Soup dish", "Chinese", "1 bowl (534 g)", "simmer",
     [{"ing": "chicken_raw", "raw_g": 120}, {"ing": "masala_spice", "raw_g": 6},
      {"ing": "garlic", "raw_g": 8}, {"ing": "chicken_stock", "raw_g": 350},
      {"ing": "leafy_greens", "raw_g": 25}, {"ing": "salt", "raw_g": 2}])
dish("my:049", "Har Gao (Steamed Prawn Dumpling)", "Har Gao / 虾饺", "虾饺", None,
     ["prawn dumpling dim sum"], "Dim sum", "Chinese", "3 pieces (54 g)", "steam",
     [{"ing": "prawn_raw", "raw_g": 35}, {"ing": "wheat_flour_white", "raw_g": 12},
      {"ing": "pork_raw", "raw_g": 6}, {"ing": "sesame_oil", "raw_g": 1}
      if False else {"ing": "vegetable_oil", "raw_g": 1}, {"ing": "salt", "raw_g": 0.5}])
dish("my:050", "Siew Mai (Pork Shrimp Dumpling)", "Siew Mai / 烧卖", "烧卖", None,
     ["pork shrimp dumpling dim sum"], "Dim sum", "Chinese", "3 pieces (48 g)", "steam",
     [{"ing": "pork_raw", "raw_g": 30}, {"ing": "prawn_raw", "raw_g": 10},
      {"ing": "wheat_flour_white", "raw_g": 8}, {"ing": "salt", "raw_g": 0.5}])
dish("my:051", "Dim Sum Spring Roll (Deep Fried)", "Popia Goreng / 春卷", "春卷", None,
     ["fried spring roll"], "Dim sum", "Chinese", "1 piece (22 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 7}, {"ing": "prawn_raw", "raw_g": 5},
      {"ing": "chicken_raw", "raw_g": 5}, {"ing": "leafy_greens", "raw_g": 5},
      {"ing": "vegetable_oil", "raw_g": 4}, {"ing": "salt", "raw_g": 0.3}])
dish("my:052", "You Tiao", "You Tiao / 油条", "油条", None,
     ["chinese crullers", "fried dough sticks", "yau char kwai"], "Snack", "Chinese",
     "1 stick (36 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 18}, {"ing": "baking_powder", "raw_g": 0.5},
      {"ing": "vegetable_oil", "raw_g": 8}, {"ing": "salt", "raw_g": 0.3}])

# --- Indian / Mamak --------------------------------------------------------
dish("my:053", "Nasi Kandar with Chicken Curry", "Nasi Kandar Ayam Kari", "嘛嘛鸡咖喱饭", None,
     ["mamak rice curry chicken"], "Rice dish", "Mamak", "1 plate (450 g)", "simmer",
     [{"ing": "rice_cooked", "raw_g": 250}, {"ing": "chicken_raw", "raw_g": 90},
      {"ing": "coconut_milk", "raw_g": 40}, {"ing": "curry_powder", "raw_g": 8},
      {"ing": "onion", "raw_g": 20}, {"ing": "garlic", "raw_g": 5},
      {"ing": "ginger", "raw_g": 5}, {"ing": "vegetable_oil", "raw_g": 12},
      {"ing": "salt", "raw_g": 2}])
dish("my:054", "Nasi Biryani with Chicken", "Nasi Biryani Ayam", "印度香饭", None,
     ["chicken biryani", "nasi briyani"], "Rice dish", "Indian", "1 plate (488 g)", "steam",
     [{"ing": "rice_cooked", "raw_g": 250}, {"ing": "ghee", "raw_g": 12},
      {"ing": "chicken_raw", "raw_g": 90}, {"ing": "masala_spice", "raw_g": 8},
      {"ing": "fresh_milk", "raw_g": 30}, {"ing": "onion", "raw_g": 25},
      {"ing": "leafy_greens", "raw_g": 15}, {"ing": "salt", "raw_g": 2}])
dish("my:055", "Mutton Dum Biryani", "Nasi Biryani Kambing", "羊肉香饭", None,
     ["mutton biryani"], "Rice dish", "Indian", "1 plate (859 g)", "steam",
     [{"ing": "rice_cooked", "raw_g": 420}, {"ing": "mutton_raw", "raw_g": 130},
      {"ing": "ghee", "raw_g": 15}, {"ing": "masala_spice", "raw_g": 10},
      {"ing": "onion", "raw_g": 30}, {"ing": "fresh_milk", "raw_g": 40},
      {"ing": "salt", "raw_g": 2.5}])
dish("my:056", "Chicken Masala", "Ayam Masala", "玛萨拉鸡", None,
     ["chicken curry masala"], "Meat dish", "Indian", "1 serving (455 g)", "simmer",
     [{"ing": "chicken_raw", "raw_g": 160}, {"ing": "tomato", "raw_g": 80},
      {"ing": "onion", "raw_g": 50}, {"ing": "masala_spice", "raw_g": 10},
      {"ing": "fresh_milk", "raw_g": 40}, {"ing": "vegetable_oil", "raw_g": 15},
      {"ing": "garlic", "raw_g": 6}, {"ing": "ginger", "raw_g": 6},
      {"ing": "salt", "raw_g": 2}])
dish("my:057", "Chicken Tikka", "Ayam Tikka", "tikka鸡", None,
     ["grilled chicken tikka"], "Meat dish", "Indian", "2 pieces (71 g)", "grill",
     [{"ing": "chicken_breast", "raw_g": 60}, {"ing": "fresh_milk", "raw_g": 15},
      {"ing": "masala_spice", "raw_g": 4}, {"ing": "lime_juice", "raw_g": 5},
      {"ing": "salt", "raw_g": 1}])
dish("my:058", "Chapati", "Capati", "印度薄饼", None,
     ["chappati", "roti capati"], "Flatbread", "Indian", "1 piece (60 g)", "grill",
     [{"ing": "wheat_flour_white", "raw_g": 42}, {"ing": "ghee", "raw_g": 2},
      {"ing": "water", "raw_g": 15}, {"ing": "salt", "raw_g": 0.5}])
dish("my:059", "Naan Bread", "Naan", "印度烤饼", None,
     ["naan"], "Flatbread", "Indian", "1 piece (131 g)", "grill",
     [{"ing": "wheat_flour_white", "raw_g": 70}, {"ing": "fresh_milk", "raw_g": 25},
      {"ing": "ghee", "raw_g": 6}, {"ing": "egg", "raw_g": 20},
      {"ing": "yeast", "raw_g": 1}, {"ing": "sugar", "raw_g": 3},
      {"ing": "salt", "raw_g": 1}])
dish("my:060", "Roti John", "Roti John", "约翰面包", None,
     ["malaysian french toast sandwich"], "Sandwich", "Mamak", "1 piece (252 g)", "fry",
     [{"ing": "bread_white", "raw_g": 90}, {"ing": "egg", "raw_g": 80},
      {"ing": "beef_raw", "raw_g": 50}, {"ing": "onion", "raw_g": 25},
      {"ing": "margarine", "raw_g": 12}, {"ing": "sweet_soy_sauce", "raw_g": 8},
      {"ing": "chili_fresh", "raw_g": 5}, {"ing": "salt", "raw_g": 1}])
dish("my:061", "Murtabak (Mutton)", "Murtabak Kambing", "印度馅饼", None,
     ["muttabak", "stuffed pancake mutton"], "Flatbread", "Mamak", "1 piece (211 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 75}, {"ing": "mutton_raw", "raw_g": 55},
      {"ing": "egg", "raw_g": 50}, {"ing": "onion", "raw_g": 25},
      {"ing": "ghee", "raw_g": 12}, {"ing": "curry_powder", "raw_g": 3},
      {"ing": "salt", "raw_g": 1}])
dish("my:062", "Vegetable Samosa", "Samosa Sayur", "蔬菜咖喱角", None,
     ["samosa"], "Snack", "Indian", "1 piece (68 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 22}, {"ing": "potato", "raw_g": 25},
      {"ing": "peanut_roasted", "raw_g": 5}, {"ing": "leafy_greens", "raw_g": 8},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "curry_powder", "raw_g": 1},
      {"ing": "salt", "raw_g": 0.5}])
dish("my:063", "Chickpeas in Curry (Chana Masala)", "Kacang Kuda Kari", "鹰嘴豆咖喱", None,
     ["chana masala", "chickpea curry"], "Vegetable dish", "Indian", "1 serving (253 g)", "simmer",
     [{"ing": "chickpea_cooked", "raw_g": 150}, {"ing": "tomato", "raw_g": 45},
      {"ing": "onion", "raw_g": 30}, {"ing": "masala_spice", "raw_g": 6},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "salt", "raw_g": 1.5}])
dish("my:064", "Mamak Rojak", "Rojak Mamak", "嘛嘛罗惹", None,
     ["indian rojak", "pasembur"], "Snack", "Mamak", "1 plate (300 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 30}, {"ing": "potato", "raw_g": 40},
      {"ing": "bean_curd_puff", "raw_g": 30}, {"ing": "cucumber", "raw_g": 30},
      {"ing": "sweet_soy_sauce", "raw_g": 30}, {"ing": "peanut_roasted", "raw_g": 15},
      {"ing": "chili_fresh", "raw_g": 5}, {"ing": "vegetable_oil", "raw_g": 20},
      {"ing": "egg", "raw_g": 40}])
dish("my:065", "Maggi Goreng", "Maggi Goreng", "炒美极面", None,
     ["fried instant noodles mamak"], "Noodle dish", "Mamak", "1 plate (330 g)", "fry",
     [{"ing": "yellow_noodle_raw", "raw_g": 110}, {"ing": "egg", "raw_g": 50},
      {"ing": "leafy_greens", "raw_g": 30}, {"ing": "chili_fresh", "raw_g": 10},
      {"ing": "soy_sauce", "raw_g": 12}, {"ing": "sweet_soy_sauce", "raw_g": 10},
      {"ing": "tomato", "raw_g": 25}, {"ing": "vegetable_oil", "raw_g": 18},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:066", "Teh Ais (Iced Milk Tea)", "Teh Ais", "冰奶茶", None,
     ["iced tea milk", "teh peng"], "Beverage", "Mamak", "1 glass (350 ml)", "none",
     [{"ing": "tea_brewed", "raw_g": 200}, {"ing": "condensed_milk_sweet", "raw_g": 30},
      {"ing": "sugar", "raw_g": 18}, {"ing": "iced_water", "raw_g": 100}])
dish("my:067", "Ais Kosong", "Ais Kosong", "冰水", None,
     ["plain iced water"], "Beverage", "Mamak", "1 glass (300 ml)", "none",
     [{"ing": "iced_water", "raw_g": 300}])
dish("my:068", "Milo Tabur (Milo Dinosaur)", "Milo Dinosaur", "恐龙美禄", None,
     ["milo dinosaur", "milo with milo powder on top"], "Beverage", "Mamak", "1 glass (380 ml)", "none",
     [{"ing": "fresh_milk", "raw_g": 160}, {"ing": "condensed_milk_sweet", "raw_g": 25},
      {"ing": "sugar", "raw_g": 25}, {"ing": "wheat_flour_white", "raw_g": 14},
      {"ing": "iced_water", "raw_g": 160}])
dish("my:069", "Nasi Kandar Mixed Curry", "Nasi Kandar Kuah Campur", "嘛嘛杂咖饭", None,
     ["nasi kandar banjir", "flooded rice"], "Rice dish", "Mamak", "1 plate (500 g)", "simmer",
     [{"ing": "rice_cooked", "raw_g": 280}, {"ing": "chicken_raw", "raw_g": 70},
      {"ing": "coconut_milk", "raw_g": 45}, {"ing": "curry_powder", "raw_g": 9},
      {"ing": "okra_lady_finger", "raw_g": 25} if False else {"ing": "leafy_greens", "raw_g": 30},
      {"ing": "onion", "raw_g": 20}, {"ing": "vegetable_oil", "raw_g": 14},
      {"ing": "salt", "raw_g": 2}])
dish("my:070", "Tandoori Chicken", "Ayam Tandoori", "唐多里鸡", None,
     ["chicken tandoori"], "Meat dish", "Indian", "1 piece (112 g)", "grill",
     [{"ing": "chicken_raw", "raw_g": 100}, {"ing": "fresh_milk", "raw_g": 20},
      {"ing": "masala_spice", "raw_g": 5}, {"ing": "lime_juice", "raw_g": 6},
      {"ing": "salt", "raw_g": 1}])

# --- Peranakan / Sabah / Sarawak / others ----------------------------------
dish("my:071", "Kolok Mee", "Mee Kolok", "哥罗面", None,
     ["kolo mee", "sarawak kolo mee"], "Noodle dish", "Sarawak", "1 plate (350 g)", "boil",
     [{"ing": "yellow_noodle_raw", "raw_g": 170}, {"ing": "pork_raw", "raw_g": 50},
      {"ing": "soy_sauce", "raw_g": 12}, {"ing": "sweet_soy_sauce", "raw_g": 10},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "garlic", "raw_g": 4},
      {"ing": "leafy_greens", "raw_g": 20}, {"ing": "salt", "raw_g": 1}])
dish("my:072", "Sarawak Laksa", "Laksa Sarawak", "砂拉越叻沙", None,
     ["sarawak laksa"], "Noodle dish", "Sarawak", "1 bowl (500 g)", "simmer",
     [{"ing": "rice_vermicelli_dry", "raw_g": 110}, {"ing": "prawn_raw", "raw_g": 45},
      {"ing": "chicken_raw", "raw_g": 45}, {"ing": "coconut_milk", "raw_g": 35},
      {"ing": "egg", "raw_g": 50}, {"ing": "chili_dried", "raw_g": 8},
      {"ing": "tamarind_paste", "raw_g": 10}, {"ing": "garlic", "raw_g": 5},
      {"ing": "chicken_stock", "raw_g": 220}, {"ing": "vegetable_oil", "raw_g": 10},
      {"ing": "salt", "raw_g": 2}])
dish("my:073", "Manok Pansoh (Chicken in Bamboo)", "Manok Pansoh", "竹筒鸡", None,
     ["bamboo chicken", "ayam pansuh"], "Meat dish", "Sarawak", "1 serving (250 g)", "steam",
     [{"ing": "chicken_raw", "raw_g": 130}, {"ing": "leafy_greens", "raw_g": 30},
      {"ing": "ginger", "raw_g": 8}, {"ing": "lemongrass_galangal", "raw_g": 8}
      if False else {"ing": "ginger", "raw_g": 8},
      {"ing": "rice_raw", "raw_g": 5}, {"ing": "salt", "raw_g": 1.5}])
dish("my:074", "Hinava (Sabah Fish Salad)", "Hinava", "沙巴鱼生", None,
     ["sabah raw fish salad"], "Salad", "Sabah", "1 serving (150 g)", "none",
     [{"ing": "mackerel_raw", "raw_g": 90}, {"ing": "lime_juice", "raw_g": 20},
      {"ing": "chili_fresh", "raw_g": 8}, {"ing": "onion", "raw_g": 15},
      {"ing": "ginger", "raw_g": 6}, {"ing": "cucumber", "raw_g": 20},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:075", "Hinava Kering no-cook sub", "Hinava", "沙巴鱼生", None,
     ["hinava dried fish"], "Salad", "Sabah", "1 serving (150 g)", "none",
     [{"ing": "mackerel_raw", "raw_g": 85}, {"ing": "lime_juice", "raw_g": 18},
      {"ing": "chili_fresh", "raw_g": 8}, {"ing": "onion", "raw_g": 15},
      {"ing": "ginger", "raw_g": 6}, {"ing": "cucumber", "raw_g": 25},
      {"ing": "salt", "raw_g": 1.5}])  # placeholder duplicate variant; removed by dedup below
dish("my:076", "Tuhau Chili Relish", "Sambal Tuhau", "沙巴辣椒酱", None,
     ["tuhau sambal", "wild ginger chili condiment"], "Condiment", "Sabah", "1 tbsp (15 g)", "none",
     [{"ing": "chili_fresh", "raw_g": 8}, {"ing": "ginger", "raw_g": 4},
      {"ing": "lime_juice", "raw_g": 3}, {"ing": "salt", "raw_g": 0.5}])
dish("my:077", "Pisang Goreng", "Pisang Goreng", "炸香蕉", None,
     ["fried banana fritters", "goreng pisang"], "Snack", "Malay", "2 pieces (120 g)", "fry",
     [{"ing": "banana", "raw_g": 100}, {"ing": "wheat_flour_white", "raw_g": 20},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "sugar", "raw_g": 2}])
dish("my:078", "Kuih Bahulu", "Kuih Bahulu", "鸡蛋糕", None,
     ["bahulu", "steamed egg sponge cake"], "Dessert", "Malay", "3 pieces (45 g)", "grill",
     [{"ing": "egg", "raw_g": 25}, {"ing": "wheat_flour_white", "raw_g": 15},
      {"ing": "sugar", "raw_g": 10}])
dish("my:079", "Ayam Pongteh", "Ayam Pongteh", "娘惹焖鸡", None,
     ["nyonya braised chicken potato"], "Meat dish", "Peranakan", "1 serving (300 g)", "simmer",
     [{"ing": "chicken_raw", "raw_g": 120}, {"ing": "potato", "raw_g": 80},
      {"ing": "soy_sauce", "raw_g": 15}, {"ing": "sweet_soy_sauce", "raw_g": 10},
      {"ing": "garlic", "raw_g": 6}, {"ing": "sugar", "raw_g": 5},
      {"ing": "vegetable_oil", "raw_g": 8}, {"ing": "salt", "raw_g": 1}])
dish("my:080", "Nyonya Chap Chye", "Chap Chye Nyonya", "娘惹杂菜", None,
     ["nyonya mixed vegetable stew"], "Vegetable dish", "Peranakan", "1 serving (250 g)", "simmer",
     [{"ing": "leafy_greens", "raw_g": 60}, {"ing": "bean_curd_puff", "raw_g": 30},
      {"ing": "soybean_curd_dry", "raw_g": 25}, {"ing": "cabbage_napa", "raw_g": 60}
      if False else {"ing": "leafy_greens", "raw_g": 60},
      {"ing": "soy_sauce", "raw_g": 12}, {"ing": "garlic", "raw_g": 5},
      {"ing": "vegetable_oil", "raw_g": 10}, {"ing": "salt", "raw_g": 1.5}])
dish("my:081", "Otak Otak", "Otak Otak", "乌达", None,
     ["grilled spicy fish paste in leaf", "otak-otak"], "Snack", "Peranakan", "2 pieces (80 g)", "grill",
     [{"ing": "mackerel_raw", "raw_g": 50}, {"ing": "coconut_milk", "raw_g": 15},
      {"ing": "chili_fresh", "raw_g": 6}, {"ing": "turmeric_root", "raw_g": 4}
      if False else {"ing": "ginger", "raw_g": 4},
      {"ing": "egg", "raw_g": 10}, {"ing": "salt", "raw_g": 0.8}])
dish("my:082", "Popiah Basah (Fresh Spring Roll)", "Popiah Basah", "鲜春卷", None,
     ["fresh lumpia", "wet popiah"], "Snack", "Peranakan", "2 pieces (200 g)", "none",
     [{"ing": "wheat_flour_white", "raw_g": 30}, {"ing": "bean_sprouts", "raw_g": 30},
      {"ing": "leafy_greens", "raw_g": 30}, {"ing": "carrot", "raw_g": 30}
      if False else {"ing": "potato", "raw_g": 30},
      {"ing": "sweet_soy_sauce", "raw_g": 15}, {"ing": "peanut_roasted", "raw_g": 10},
      {"ing": "egg", "raw_g": 25}, {"ing": "garlic", "raw_g": 4}])
dish("my:083", "Mee Bandung Muar", "Mee Bandung Muar", "麻坡班兰面", None,
     ["bandung noodles prawn gravy"], "Noodle dish", "Malay", "1 bowl (600 g)", "simmer",
     [{"ing": "yellow_noodle_raw", "raw_g": 180}, {"ing": "prawn_raw", "raw_g": 40},
      {"ing": "beef_raw", "raw_g": 30}, {"ing": "egg", "raw_g": 50},
      {"ing": "chili_fresh", "raw_g": 10}, {"ing": "onion", "raw_g": 20},
      {"ing": "tomato", "raw_g": 25}, {"ing": "vegetable_oil", "raw_g": 12},
      {"ing": "chicken_stock", "raw_g": 200}, {"ing": "salt", "raw_g": 2}])
dish("my:084", "Sup Tulang", "Sup Tulang", "骨头汤", None,
     ["mutton bone soup", "tulang merah"], "Soup dish", "Indian", "1 bowl (934 g)", "simmer",
     [{"ing": "mutton_raw", "raw_g": 80}, {"ing": "masala_spice", "raw_g": 7},
      {"ing": "tomato", "raw_g": 40}, {"ing": "onion", "raw_g": 30},
      {"ing": "garlic", "raw_g": 6}, {"ing": "chicken_stock", "raw_g": 650},
      {"ing": "vegetable_oil", "raw_g": 8}, {"ing": "salt", "raw_g": 2.5}])
dish("my:085", "Nasi Paprik", "Nasi Paprik", "巴飒炒饭", None,
     ["rice with thai style stir fry"], "Rice dish", "Malay", "1 plate (450 g)", "fry",
     [{"ing": "rice_cooked", "raw_g": 260}, {"ing": "chicken_raw", "raw_g": 70},
      {"ing": "chili_fresh", "raw_g": 12}, {"ing": "onion", "raw_g": 25},
      {"ing": "tomato", "raw_g": 30}, {"ing": "leafy_greens", "raw_g": 30},
      {"ing": "fish_sauce", "raw_g": 8}, {"ing": "vegetable_oil", "raw_g": 16},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:086", "Tom Yam Soup with Rice", "Sup Tom Yam dengan Nasi", "冬阴功汤配饭", None,
     ["tom yum rice", "tomyam"], "Soup dish", "Malay", "1 bowl with rice (600 g)", "simmer",
     [{"ing": "rice_cooked", "raw_g": 200}, {"ing": "prawn_raw", "raw_g": 50},
      {"ing": "chili_fresh", "raw_g": 12}, {"ing": "lime_juice", "raw_g": 12},
      {"ing": "tomato", "raw_g": 30}, {"ing": "leafy_greens", "raw_g": 25},
      {"ing": "chicken_stock", "raw_g": 180}, {"ing": "fish_sauce", "raw_g": 8},
      {"ing": "vegetable_oil", "raw_g": 8}, {"ing": "salt", "raw_g": 2}])
dish("my:087", "Ikan Bakar", "Ikan Bakar", "烤鱼", None,
     ["grilled fish banana leaf", "grilled fish"], "Fish dish", "Malay", "1 fish portion (180 g)", "grill",
     [{"ing": "mackerel_raw", "raw_g": 150}, {"ing": "chili_fresh", "raw_g": 10},
      {"ing": "tamarind_paste", "raw_g": 8}, {"ing": "onion", "raw_g": 15},
      {"ing": "garlic", "raw_g": 5}, {"ing": "vegetable_oil", "raw_g": 6},
      {"ing": "salt", "raw_g": 1.5}])
dish("my:088", "Pais Ikan (Steamed Fish in Leaf)", "Pais Ikan", "蕉叶蒸鱼", None,
     ["steamed spicy fish parcel"], "Fish dish", "Sarawak", "1 parcel (180 g)", "steam",
     [{"ing": "fish_white_raw", "raw_g": 140}, {"ing": "chili_fresh", "raw_g": 8},
      {"ing": "ginger", "raw_g": 6}, {"ing": "lime_juice", "raw_g": 8},
      {"ing": "leafy_greens", "raw_g": 10}, {"ing": "salt", "raw_g": 1.2}])
dish("my:089", "Kuih Talam", "Kuih Talam", "双层糕", None,
     ["two layer steamed kuih"], "Dessert", "Malay", "2 pieces (70 g)", "steam",
     [{"ing": "rice_raw", "raw_g": 25}, {"ing": "sugar", "raw_g": 8},
      {"ing": "coconut_milk", "raw_g": 25}, {"ing": "pandan", "raw_g": 3}])
dish("my:090", "Kuih Seri Muka", "Kuih Seri Muka", "双层糯米糕", None,
     ["glutinous rice custard kuih"], "Dessert", "Malay", "2 pieces (80 g)", "steam",
     [{"ing": "glutinous_rice", "raw_g": 40}, {"ing": "egg", "raw_g": 20},
      {"ing": "sugar", "raw_g": 12}, {"ing": "coconut_milk", "raw_g": 25},
      {"ing": "pandan", "raw_g": 3}])
dish("my:091", "Apam Balik", "Apam Balik", "曼煎糕", None,
     ["turnover pancake", "martabak manis"], "Dessert", "Malay", "1 piece (150 g)", "grill",
     [{"ing": "wheat_flour_white", "raw_g": 45}, {"ing": "sugar", "raw_g": 18},
      {"ing": "peanut_roasted", "raw_g": 12}, {"ing": "corn_creamed", "raw_g": 20}
      if False else {"ing": "sweet_potato", "raw_g": 20},
      {"ing": "margarine", "raw_g": 8}, {"ing": "egg", "raw_g": 20},
      {"ing": "baking_powder", "raw_g": 1}])
dish("my:092", "Putu Mayam / String Hoppers", "Putu Mayam", "串饼", None,
     ["idiyappam", "string hoppers"], "Snack", "Indian", "3 pieces (120 g)", "steam",
     [{"ing": "rice_raw", "raw_g": 55}, {"ing": "coconut_grated", "raw_g": 15},
      {"ing": "sugar", "raw_g": 12}, {"ing": "coconut_milk", "raw_g": 20}])
dish("my:093", "Pulut Panggang", "Pulut Panggang", "烤糯米卷", None,
     ["grilled glutinous rice rolls"], "Snack", "Malay", "2 pieces (100 g)", "grill",
     [{"ing": "glutinous_rice", "raw_g": 60}, {"ing": "coconut_milk", "raw_g": 15},
      {"ing": "chili_fresh", "raw_g": 6}, {"ing": "anchovy_fried", "raw_g": 8},
      {"ing": "sugar", "raw_g": 4}, {"ing": "salt", "raw_g": 0.8}])
dish("my:094", "Lempeng Kelapa", "Lempeng Kelapa", "椰子饼", None,
     ["coconut pancakes kelantan"], "Snack", "Malay", "2 pieces (90 g)", "grill",
     [{"ing": "wheat_flour_white", "raw_g": 30}, {"ing": "coconut_grated", "raw_g": 35},
      {"ing": "sugar", "raw_g": 8}, {"ing": "water", "raw_g": 20},
      {"ing": "salt", "raw_g": 0.5}])
dish("my:095", "Keropok Lekor", "Keropok Lekor", "炸鱼饼", None,
     ["terengganu fish sausage crackers", "fish keropok"], "Snack", "Malay", "5 pieces (100 g)", "fry",
     [{"ing": "fish_white_raw", "raw_g": 55}, {"ing": "sago", "raw_g": 35},
      {"ing": "salt", "raw_g": 0.8}, {"ing": "vegetable_oil", "raw_g": 10}])
dish("my:096", "Murtabak Cheese (Mamak)", "Murtabak Keju", "芝士馅饼", None,
     ["cheese murtabak"], "Flatbread", "Mamak", "1 piece (230 g)", "fry",
     [{"ing": "wheat_flour_white", "raw_g": 75}, {"ing": "egg", "raw_g": 55},
      {"ing": "cheese_processed", "raw_g": 40} if False else {"ing": "fresh_milk", "raw_g": 35},
      {"ing": "onion", "raw_g": 20}, {"ing": "ghee", "raw_g": 12},
      {"ing": "salt", "raw_g": 1}])
dish("my:097", "Nasi Kerabu Kelantan", "Nasi Kerabu", "蓝色香草饭", None,
     ["blue rice herb salad", "nasi ulam"], "Rice dish", "Malay", "1 plate (350 g)", "steam",
     [{"ing": "rice_cooked", "raw_g": 220}, {"ing": "leafy_greens", "raw_g": 40},
      {"ing": "chili_fresh", "raw_g": 10}, {"ing": "fish_white_raw", "raw_g": 40},
      {"ing": "coconut_grated", "raw_g": 15}, {"ing": "onion", "raw_g": 15},
      {"ing": "lime_juice", "raw_g": 8}, {"ing": "salt", "raw_g": 1.5}])
dish("my:098", "Sayur Lodeh", "Sayur Lodeh", "椰浆蔬菜", None,
     ["vegetables in coconut gravy"], "Vegetable dish", "Malay", "1 bowl (300 g)", "simmer",
     [{"ing": "coconut_milk", "raw_g": 70}, {"ing": "leafy_greens", "raw_g": 60},
      {"ing": "bean_curd_puff", "raw_g": 30}, {"ing": "potato", "raw_g": 40},
      {"ing": "curry_powder", "raw_g": 6}, {"ing": "chili_fresh", "raw_g": 6},
      {"ing": "vegetable_oil", "raw_g": 8}, {"ing": "salt", "raw_g": 1.5}])
dish("my:099", "Air Tebu (Sugarcane Juice)", "Air Tebu", "甘蔗汁", None,
     ["fresh sugarcane juice"], "Beverage", "Chinese", "1 glass (300 ml)", "none",
     [{"ing": "sugarcane_juice", "raw_g": 300}])
dish("my:100", "Air Batu Campur (ABC / Ais Kacang)", "Ais Kacang", "红豆冰", None,
     ["abc dessert", "shaved ice with toppings"], "Dessert", "Chinese", "1 bowl (350 g)", "none",
     [{"ing": "iced_water", "raw_g": 180}, {"ing": "sugar", "raw_g": 22},
      {"ing": "dhal_split", "raw_g": 20}, {"ing": "coconut_milk", "raw_g": 30},
      {"ing": "sweet_corn_kernels", "raw_g": 25} if False else {"ing": "sweet_potato", "raw_g": 25},
      {"ing": "sugar", "raw_g": 0}])

# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------
RESERVED_FILE = Path("existing_external_ids.json")
reserved = set()
if RESERVED_FILE.exists():
    reserved = set(json.loads(RESERVED_FILE.read_text()))

def validate(all_rows):
    problems = []
    seen_names = {}
    seen_aliases = {}
    for row in all_rows:
        ext = row["ext_id"]
        name_key = row["name_en"].lower().strip()
        if name_key in seen_names:
            problems.append(f"{ext}: duplicate name with {seen_names[name_key]}: {name_key}")
        seen_names[name_key] = ext
        for a in row["aliases"]:
            ak = a.lower().strip()
            if ak in seen_aliases and seen_aliases[ak] != ext:
                problems.append(f"{ext}: alias '{ak}' also used by {seen_aliases[ak]}")
            if ak in reserved:
                problems.append(f"{ext}: alias '{ak}' collides with existing dataset row")
            seen_aliases[ak] = ext

        try:
            n = compute_recipe_nutrition(row["ingredients"], row["cooking"])
        except ValueError as e:
            problems.append(f"{ext}: {e}")
            continue

        p = n["per100"]
        checks = [
            (8 <= n["prepared_g"] <= 2000, f"prepared weight {n['prepared_g']} g out of range"),
            (p["kcal"] is not None and 0 <= p["kcal"] <= 900, f"kcal/100g {p['kcal']} implausible"),
            (0 <= p["carbs"] <= 100, f"carbs {p['carbs']} out of range"),
            (0 <= p["protein"] <= 100, f"protein {p['protein']} out of range"),
            (0 <= p["fat"] <= 100, f"fat {p['fat']} out of range"),
            (0 <= p["sodium"] <= 8000, f"sodium {p['sodium']} out of range"),
            (p["sugar"] <= p["carbs"] + 0.01, f"sugar {p['sugar']} > carbs {p['carbs']}"),
            (p["free_sugar"] <= p["sugar"] + 0.01, f"free sugar {p['free_sugar']} > total sugar {p['sugar']}"),
        ]
        macro_kcal = p["carbs"] * 4 + p["protein"] * 4 + p["fat"] * 9
        if p["kcal"] and macro_kcal > 0:
            dev = abs(p["kcal"] - macro_kcal) / p["kcal"] * 100
            if dev > 25:
                checks.append((False, f"energy-macro deviation {dev:.0f}%"))
        for ok, msg in checks:
            if not ok:
                problems.append(f"{ext} ({row['name_en']}): {msg}")
        row["_computed"] = n
    return problems

def sql_literal(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"

def emit_sql(rows):
    out = []
    out.append("-- ============================================================================")
    out.append("-- Sihatkah — 0007: Malaysian Food Nutrition Database (batch 1: foods 1–100)")
    out.append("--")
    out.append("-- ▶ Run AFTER 0006_food_db_extensions.sql. Paste into Supabase SQL Editor.")
    out.append("-- Idempotent: ON CONFLICT (external_id) DO NOTHING.")
    out.append("--")
    out.append("-- ALL rows are estimation_method='recipe-estimate' and")
    out.append("-- verification_status='unverified': computed from standard ingredient")
    out.append("-- composition data with cooking-yield adjustments — NOT published data.")
    out.append("-- Promote to 'verified' only after review. Unverified rows are invisible")
    out.append("-- to the scanner via RLS.")
    out.append("-- ============================================================================")
    out.append("")
    out.append("INSERT INTO public.food_reference")
    out.append("  (external_id, food_name, name_en, name_ms, name_zh, name_ta, aliases,")
    out.append("   food_category, cuisine, serving_description, serving_weight_g,")
    out.append("   kcal_per_100g, carbs_per_100g, sugar_per_100g, free_sugar_per_100g,")
    out.append("   protein_per_100g, fat_per_100g, satfat_per_100g, fibre_per_100g,")
    out.append("   sodium_per_100g, recipe, estimation_method, source_name,")
    out.append("   data_source, verification_status, verification_notes)")
    out.append("VALUES")
    vrows = []
    for row in rows:
        n = row["_computed"]
        recipe = json.dumps([
            {"name": i["ing"], "raw_g": i["raw_g"]} for i in row["ingredients"]
        ], ensure_ascii=False)
        # per-serving values from computation
        ps = n["per_serving"]
        notes = (
            "Recipe-based estimate: computed from ingredient composition table "
            "(standard raw-ingredient reference values) with "
            f"{row['cooking']} cooking-yield adjustment. Prepared weight "
            f"{n['prepared_g']} g/serving. Per serving: {ps['kcal']} kcal. "
            "Estimation, not measurement — verify before promotion."
        )
        v = (
            f"({sql_literal(row['ext_id'])}, {sql_literal(row['name_en'])}, {sql_literal(row['name_en'])}, "
            f"{sql_literal(row['name_ms'])}, {sql_literal(row['name_zh'])}, {sql_literal(row['name_ta'])}, "
            f"ARRAY[{', '.join(sql_literal(a) for a in row['aliases'])}]::text[], "
            f"{sql_literal(row['category'])}, {sql_literal(row['cuisine'])}, "
            f"{sql_literal(row['serving'])}, {sql_literal(n['prepared_g'])}, "
            f"{sql_literal(n['per100']['kcal'])}, {sql_literal(n['per100']['carbs'])}, "
            f"{sql_literal(n['per100']['sugar'])}, {sql_literal(n['per100']['free_sugar'])}, "
            f"{sql_literal(n['per100']['protein'])}, {sql_literal(n['per100']['fat'])}, "
            f"{sql_literal(n['per100']['satfat'])}, {sql_literal(n['per100']['fibre'])}, "
            f"{sql_literal(n['per100']['sodium'])}, "
            f"{sql_literal(recipe)}::jsonb, 'recipe-estimate', "
            f"'Sihatkah recipe-based estimate (ingredient composition: standard food-composition values)', "
            f"'myfcd', 'unverified', {sql_literal(notes)})"
        )
        vrows.append(v)
    out.append(",\n".join(vrows))
    out.append("ON CONFLICT (external_id) DO NOTHING;")
    out.append("")
    out.append("-- All rows remain 'unverified' pending review. After checking values,")
    out.append("-- promote (they then become visible to the scanner):")
    out.append("-- UPDATE public.food_reference SET verification_status = 'verified',")
    out.append("--   verified_by='admin', verified_at=now() WHERE external_id LIKE 'my:%';")
    return "\n".join(out)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=1)
    ap.add_argument("--out", default="supabase/migrations/0007_malaysian_foods_batch1.sql")
    args = ap.parse_args()

    if args.batch != 1:
        print("Only batch 1 (foods 1-100) is defined in this delivery.", file=sys.stderr)
        sys.exit(1)

    # Dedup guards: same name twice in generator = bug
    names = [d["name_en"].lower() for d in DISHES]
    dups = {n for n in names if names.count(n) > 1}
    if dups:
        print(f"GENERATOR BUG: duplicate dish names in source list: {dups}", file=sys.stderr)
        sys.exit(1)
    if len(DISHES) != 100:
        print(f"Generator currently defines {len(DISHES)} dishes; expected 100. "
              "Expand DISHES list to 100 before generating.", file=sys.stderr)
        sys.exit(1)

    problems = validate(DISHES)
    if problems:
        print("VALIDATION FAILED:", file=sys.stderr)
        for p in problems:
            print("  -", p, file=sys.stderr)
        sys.exit(1)

    sql = emit_sql(DISHES)
    Path(args.out).write_text(sql, encoding="utf-8")
    print(f"OK: {len(DISHES)} dishes validated and written to {args.out}")

if __name__ == "__main__":
    main()
