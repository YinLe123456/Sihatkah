p = 'supabase/functions/analyse-food/index.ts'
src = open(p, encoding='utf-8').read()

# 1. JSON spec: add alternative_names + recognition_uncertainty
old = '{"food_name":"<dish name>","serving_label":"<e.g. 1 plate (~350 g)>","ingredients":[{"name":"<component in English>","portion_description":"<e.g. 1 cup rice>","estimated_grams":<number or null>,"confidence":"high|medium|low"}],"cooking_method":"<fried/steamed/grilled/raw/unknown>","questions":["<question>"...]'
assert old in src, 'json spec not found'
new = '{"food_name":"<dish name>","alternative_names":["<other known aliases, Malay/Chinese/English>"],"recognition_uncertainty":"low|medium|high","serving_label":"<e.g. 1 plate (~350 g)>","ingredients":[{"name":"<component in English>","portion_description":"<e.g. 1 cup rice>","estimated_grams":<number or null>,"confidence":"high|medium|low"}],"cooking_method":"<fried/steamed/grilled/raw/unknown>","questions":["<question>"...]'
src = src.replace(old, new)

# 2. Rules additions
old2 = '- Identify visible dishes and components. Include hidden-likely components (sauces, sugar in drinks, coconut milk, oil) with confidence "low".'
assert old2 in src
new2 = '''- Cover Malaysian, Singaporean, Chinese, Indian, Mamak, Peranakan, Western foods, fruits, beverages and mixed plates.
- Identify each visible component SEPARATELY (staple, proteins, vegetables, sauces, drinks) - never collapse a mixed plate into one generic dish.
- alternative_names: 1-4 well-known aliases for the dish (Malay/Chinese/English variants). Empty array if none.
- recognition_uncertainty: "low" when dish and components are clear, "medium" if partly guessed, "high" if unclear or unfamiliar.
- Include hidden-likely components (sauces, sugar in drinks, coconut milk, absorbed oil) with confidence "low", and add a clarification question when their quantity is not estimable.'''
src = src.replace(old2, new2)

# 3. VisionResult interface
old3 = '''interface VisionResult {
  food_name: string
  serving_label: string'''
assert old3 in src
new3 = '''interface VisionResult {
  food_name: string
  alternative_names?: string[]
  recognition_uncertainty?: 'low' | 'medium' | 'high'
  serving_label: string'''
src = src.replace(old3, new3)

# 4. Response payload
old4 = """      foodName: vision.food_name,
      servingLabel: vision.serving_label,"""
assert old4 in src
new4 = """      foodName: vision.food_name,
      alternativeNames: Array.isArray(vision.alternative_names) ? vision.alternative_names.slice(0, 5) : [],
      recognitionUncertainty: vision.recognition_uncertainty ?? 'medium',
      servingLabel: vision.serving_label,"""
src = src.replace(old4, new4)

# 5. REF columns + DishRefRow: add free_sugar
old5 = "'id, food_name, aliases, estimation_method, kcal_per_100g, carbs_per_100g, sugar_per_100g, sodium_per_100g, protein_per_100g, fat_per_100g, satfat_per_100g, fibre_per_100g'"
assert old5 in src
src = src.replace(old5, old5.replace('fibre_per_100g', 'fibre_per_100g, free_sugar_per_100g'))
old6 = """  satfat_per_100g: number | null
  fibre_per_100g: number | null
}"""
assert old6 in src
new6 = """  satfat_per_100g: number | null
  fibre_per_100g: number | null
  free_sugar_per_100g: number | null
}"""
src = src.replace(old6, new6, 1)
open(p, 'w', encoding='utf-8').write(src)
print('patched')
