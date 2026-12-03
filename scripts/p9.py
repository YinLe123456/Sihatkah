# Edge function: pass free_sugar from verified rows into the per-100g result
p = 'supabase/functions/analyse-food/index.ts'
src = open(p, encoding='utf-8').read()

# rowToResult: include freeSugar
old = """const rowToResult = (row: DishRefRow): LookupResult => ({
  per100g: {
    kcal: row.kcal_per_100g,
    carbs: row.carbs_per_100g,
    sugar: row.sugar_per_100g,"""
assert old in src
new = """const rowToResult = (row: DishRefRow): LookupResult => ({
  per100g: {
    kcal: row.kcal_per_100g,
    carbs: row.carbs_per_100g,
    sugar: row.sugar_per_100g,
    freeSugar: row.free_sugar_per_100g,"""
src = src.replace(old, new)

# IngredientNutrients interface: add freeSugar
old2 = """interface IngredientNutrients {
  kcal: number | null
  carbs: number | null
  sugar: number | null"""
assert old2 in src
src = src.replace(old2, """interface IngredientNutrients {
  kcal: number | null
  carbs: number | null
  sugar: number | null
  freeSugar: number | null""")
# emptyNutrients + totals init include it
old3 = """function emptyNutrients(): IngredientNutrients {
  return { kcal: null, carbs: null, sugar: null, sodium: null, protein: null, fat: null, satfat: null, fibre: null }
}"""
assert old3 in src
src = src.replace(old3, """function emptyNutrients(): IngredientNutrients {
  return { kcal: null, carbs: null, sugar: null, freeSugar: null, sodium: null, protein: null, fat: null, satfat: null, fibre: null }
}""")
old4 = """    const totals: IngredientNutrients = {
      kcal: 0, carbs: 0, sugar: 0, sodium: 0, protein: 0, fat: 0, satfat: 0, fibre: 0,
    }"""
assert old4 in src
src = src.replace(old4, """    const totals: IngredientNutrients = {
      kcal: 0, carbs: 0, sugar: 0, freeSugar: 0, sodium: 0, protein: 0, fat: 0, satfat: 0, fibre: 0,
    }""")
# nutrition assembly: freeSugar
old5 = """      sugar: covered.includes('sugar') ? Math.round(totals.sugar * 10) / 10 : null,"""
assert old5 in src
src = src.replace(old5, """      sugar: covered.includes('sugar') ? Math.round(totals.sugar * 10) / 10 : null,
      freeSugar: covered.includes('freeSugar') ? Math.round(totals.freeSugar * 10) / 10 : null,""")
open(p, 'w', encoding='utf-8').write(src)
print('free sugar pipeline added')
