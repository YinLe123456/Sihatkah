p = 'supabase/functions/analyse-food/index.ts'
src = open(p, encoding='utf-8').read()
old = "      kcal: 0, carbs: 0, sugar: 0, sodium: 0, protein: 0, fat: 0, satfat: 0, fibre: 0,"
assert old in src
src = src.replace(old, "      kcal: 0, carbs: 0, sugar: 0, freeSugar: 0, sodium: 0, protein: 0, fat: 0, satfat: 0, fibre: 0,", 1)
old5 = "      sugar: covered.includes('sugar') ? Math.round(totals.sugar * 10) / 10 : null,"
assert old5 in src
src = src.replace(old5, "      sugar: covered.includes('sugar') ? Math.round(totals.sugar * 10) / 10 : null,\n      freeSugar: covered.includes('freeSugar') ? Math.round(totals.freeSugar * 10) / 10 : null,", 1)
open(p, 'w', encoding='utf-8').write(src)
print('totals + assembly patched')
