p = 'supabase/functions/analyse-food/index.ts'
src = open(p, encoding='utf-8').read()

# 1. JSON spec: add alternative_names + recognition_uncertainty (anchored on
#    the actual current text).
old = '{"food_name":"<dish name>","serving_label":"<e.g. 1 plate (~350 g)>","ingredients":['
assert old in src, 'spec anchor'
src = src.replace(old, '{"food_name":"<dish name>","alternative_names":["<other known aliases, Malay/Chinese/English>"],"recognition_uncertainty":"low|medium|high","serving_label":"<e.g. 1 plate (~350 g)>","ingredients":[')

# 2. Rules: append new lines after the estimated_grams rule.
old2 = '- estimated_grams = EDIBLE prepared weight of that component alone. If not estimable, use null.'
assert old2 in src, 'rules anchor'
new2 = ('- estimated_grams = EDIBLE prepared weight of that component alone. If not estimable, use null.\n'
        '- Cover Malaysian, Singaporean, Chinese, Indian, Mamak, Peranakan, Western foods, fruits, beverages and mixed plates.\n'
        '- Identify each visible component SEPARATELY (staple, proteins, vegetables, sauces, drinks) - never collapse a mixed plate into one generic dish.\n'
        '- alternative_names: 1-4 well-known aliases of the dish (Malay/Chinese/English variants). Empty array if none.\n'
        '- recognition_uncertainty: "low" when the dish and components are clear, "medium" if partly guessed, "high" if unclear or unfamiliar.')
src = src.replace(old2, new2)

# 3. VisionResult interface
old3 = 'interface VisionResult {\n  food_name: string\n  serving_label: string'
assert old3 in src, 'iface anchor'
src = src.replace(old3, "interface VisionResult {\n  food_name: string\n  alternative_names?: string[]\n  recognition_uncertainty?: 'low' | 'medium' | 'high'\n  serving_label: string")

# 4. Response payload
old4 = '      foodName: vision.food_name,\n      servingLabel: vision.serving_label,'
assert old4 in src, 'payload anchor'
src = src.replace(old4, "      foodName: vision.food_name,\n      alternativeNames: Array.isArray(vision.alternative_names) ? vision.alternative_names.slice(0, 5) : [],\n      recognitionUncertainty: vision.recognition_uncertainty ?? 'medium',\n      servingLabel: vision.serving_label,")

# 5. REF columns + row interface: free sugar
old5 = "'id, food_name, aliases, estimation_method, kcal_per_100g, carbs_per_100g, sugar_per_100g, sodium_per_100g, protein_per_100g, fat_per_100g, satfat_per_100g, fibre_per_100g'"
assert old5 in src, 'ref cols'
src = src.replace(old5, old5.replace('fibre_per_100g', 'fibre_per_100g, free_sugar_per_100g'))
old6 = '  satfat_per_100g: number | null\n  fibre_per_100g: number | null\n}'
assert old6 in src, 'row iface'
src = src.replace(old6, '  satfat_per_100g: number | null\n  fibre_per_100g: number | null\n  free_sugar_per_100g: number | null\n}', 1)

open(p, 'w', encoding='utf-8').write(src)
print('all 6 patches applied')
