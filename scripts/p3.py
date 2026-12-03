p = 'supabase/functions/analyse-food/index.ts'
src = open(p, encoding='utf-8').read()

# 1. JSON spec line (use substring from file to avoid escape mismatches)
import re
i = src.find('Return ONLY valid JSON')
j = src.find('\n', src.find('"questions":["<question>"...', i))
old_line = src[i:j]
new_line = 'Return ONLY valid JSON (no markdown) matching exactly:\n{"food_name":"<dish name>","alternative_names":["<other known aliases, Malay/Chinese/English>"],"recognition_uncertainty":"low|medium|high","serving_label":"<e.g. 1 plate (~350 g)>","ingredients":[{"name":"<component in English>","portion_description":"<e.g. 1 cup rice>","estimated_grams":<number or null>,"confidence":"high|medium|low"}],"cooking_method":"<fried/steamed/grilled/raw/unknown>","questions":["<question>"...]'
src = src.replace(old_line, new_line)

# 2. Rules block addition
old2 = '- Identify visible dishes and components. Include hidden-likely components (sauces, sugar in drinks, coconut milk, oil) with confidence "low".'
assert old2 in src, 'rules anchor'
new2 = ('- Cover Malaysian, Singaporean, Chinese, Indian, Mamak, Peranakan, Western foods, fruits, beverages and mixed plates.\n'
        '- Identify each visible component SEPARATELY (staple, proteins, vegetables, sauces, drinks) - never collapse a mixed plate into one generic dish.\n'
        '- alternative_names: 1-4 well-known aliases (Malay/Chinese/English variants). Empty array if none.\n'
        '- recognition_uncertainty: "low" when dish and components are clear, "medium" if partly guessed, "high" if unclear or unfamiliar.\n'
        '- Include hidden-likely components (sauces, sugar in drinks, coconut milk, absorbed oil) with confidence "low", and add a clarification question when their quantity is not estimable.')
src = src.replace(old2, new2)

# 3. VisionResult interface
old3 = 'interface VisionResult {\n  food_name: string\n  serving_label: string'
assert old3 in src, 'interface anchor'
src = src.replace(old3, 'interface VisionResult {\n  food_name: string\n  alternative_names?: string[]\n  recognition_uncertainty?: \'low\' | \'medium\' | \'high\'\n  serving_label: string')

# 4. Response payload
old4 = '      foodName: vision.food_name,\n      servingLabel: vision.serving_label,'
assert old4 in src, 'payload anchor'
src = src.replace(old4, '      foodName: vision.food_name,\n      alternativeNames: Array.isArray(vision.alternative_names) ? vision.alternative_names.slice(0, 5) : [],\n      recognitionUncertainty: vision.recognition_uncertainty ?? \'medium\',\n      servingLabel: vision.serving_label,')

# 5. REF columns + row interface free sugar
old5 = "'id, food_name, aliases, estimation_method, kcal_per_100g, carbs_per_100g, sugar_per_100g, sodium_per_100g, protein_per_100g, fat_per_100g, satfat_per_100g, fibre_per_100g'"
assert old5 in src, 'ref cols'
src = src.replace(old5, "'id, food_name, aliases, estimation_method, kcal_per_100g, carbs_per_100g, sugar_per_100g, sodium_per_100g, protein_per_100g, fat_per_100g, satfat_per_100g, fibre_per_100g, free_sugar_per_100g'")
old6 = '  fibre_per_100g: number | null\n}'
assert old6 in src, 'row iface'
src = src.replace(old6, '  fibre_per_100g: number | null\n  free_sugar_per_100g: number | null\n}', 1)

open(p, 'w', encoding='utf-8').write(src)
print('all patched')
