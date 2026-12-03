# Fix 1: save path — derive approximate kcal from macros when kcal is null
# but all macros exist; label partial estimates as "X kcal — Partial estimate".
p = 'src/pages/FoodScanPage.tsx'
src = open(p, encoding='utf-8').read()
old = """    const scaledNow = scaleNutrition(analysis.nutritionPerServing, multiplier)
    setSaving(true)"""
assert old in src
new = """    const scaledNow = scaleNutrition(analysis.nutritionPerServing, multiplier)
    // Approximate energy from macros when all three exist and reference kcal
    // is missing (4/4/9 kcal per gram). Sugar is part of carbs, never extra.
    const displayKcal =
      scaledNow.kcal ??
      (scaledNow.carbs !== null && scaledNow.protein !== null && scaledNow.fat !== null
        ? Math.round(scaledNow.carbs * 4 + scaledNow.protein * 4 + scaledNow.fat * 9)
        : null)
    setSaving(true)"""
src = src.replace(old, new)

old2 = """      value: analysis.partial || scaledNow.kcal === null ? 'kcal unavailable' : `${scaledNow.kcal} kcal`,"""
assert old2 in src
new2 = """      value: displayKcal === null
        ? 'Energy unavailable'
        : analysis.partial
          ? `${displayKcal} kcal — Partial estimate`
          : `${displayKcal} kcal`,"""
src = src.replace(old2, new2)

old3 = """        (scaledNow.kcal !== null
          ? `${analysis.partial ? 'partial est.' : 'est.'} ${scaledNow.kcal} kcal (food references)`
          : 'energy estimate unavailable') +"""
assert old3 in src
new3 = """        (displayKcal !== null
          ? `${analysis.partial ? 'partial est.' : 'est.'} ${displayKcal} kcal (food references)`
          : 'energy estimate unavailable') +"""
src = src.replace(old3, new3)

old4 = """      nutrition: {
        // Partial estimates keep their AVAILABLE per-nutrient values; only
        // genuinely missing nutrients stay null. Unreliable totals are still
        // excluded from warnings via `reliable`, but the numbers exist.
        kcal: scaledNow.kcal,"""
assert old4 in src
new4 = """      nutrition: {
        // Partial estimates keep their AVAILABLE per-nutrient values; only
        // genuinely missing nutrients stay null. Macro-derived approximate
        // energy is used when reference kcal is missing.
        kcal: displayKcal,"""
src = src.replace(old4, new4)
open(p, 'w', encoding='utf-8').write(src)
print('save path kcal fixed')

# Fix 2: Diary rendering — show "X kcal — Partial estimate" for partial,
# "Energy unavailable" only when nothing usable.
p2 = 'src/pages/DiaryPage.tsx'
s2 = open(p2, encoding='utf-8').read()
old5 = """                              {record.nutrition.kcal == null ? 'Energy unavailable' : `${record.nutrition.kcal} kcal est.`}"""
assert old5 in s2
new5 = """                              {record.nutrition.kcal == null
                                ? 'Energy unavailable'
                                : record.nutrition.partial
                                  ? `${record.nutrition.kcal} kcal — Partial estimate`
                                  : `${record.nutrition.kcal} kcal est.`}"""
s2 = s2.replace(old5, new5)
old6 = """                                  {record.nutrition.kcal == null ? 'Energy unavailable' : `${record.nutrition.kcal} kcal est.`}"""
assert old6 in s2
new6 = """                                  {record.nutrition.kcal == null
                                    ? 'Energy unavailable'
                                    : record.nutrition.partial
                                      ? `${record.nutrition.kcal} kcal — Partial estimate`
                                      : `${record.nutrition.kcal} kcal est.`}"""
s2 = s2.replace(old6, new6)
open(p2, 'w', encoding='utf-8').write(s2)
print('diary kcal labels fixed')

# Fix 3: Insights same treatment
p3 = 'src/pages/InsightsPage.tsx'
s3 = open(p3, encoding='utf-8').read()
old7 = "{meal.time} · {meal.nutrition!.kcal == null ? 'Energy unavailable' : `est. ${meal.nutrition!.kcal} kcal`}"
assert old7 in s3
new7 = "{meal.time} · {meal.nutrition!.kcal == null ? 'Energy unavailable' : meal.nutrition!.partial ? `${meal.nutrition!.kcal} kcal — Partial estimate` : `est. ${meal.nutrition!.kcal} kcal`}"
s3 = s3.replace(old7, new7)
open(p3, 'w', encoding='utf-8').write(s3)
print('insights kcal labels fixed')
