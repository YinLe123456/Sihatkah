# Frontend service + page: surface alternativeNames, recognitionUncertainty,
# freeSugar; editable food name is already present (mealName input).
p = 'src/services/foodAnalysis.ts'
src = open(p, encoding='utf-8').read()
old = """export interface FoodAnalysis {
  foodName: string
  servingLabel: string"""
assert old in src
new = """export interface FoodAnalysis {
  foodName: string
  /** Alternative dish names from recognition (Malay/Chinese/English). */
  alternativeNames?: string[]
  /** Recognition uncertainty reported by the vision model. */
  recognitionUncertainty?: 'low' | 'medium' | 'high'
  servingLabel: string"""
src = src.replace(old, new)
old2 = """  satfat?: number | null  // g — from USDA reference data
}"""
assert old2 in src
src = src.replace(old2, """  satfat?: number | null  // g — from USDA reference data
  freeSugar?: number | null  // g — distinct from total sugar; null when unknown
}""")
open(p, 'w', encoding='utf-8').write(src)
print('service updated')

p2 = 'src/pages/FoodScanPage.tsx'
s2 = open(p2, encoding='utf-8').read()
# Show alt names + recognition uncertainty under the dish title
old3 = """                <h2 className="mt-1 text-xl font-extrabold text-ink">{analysis.foodName}</h2>
                <p className="text-sm text-ink-soft">{analysis.servingLabel}</p>"""
assert old3 in s2
new3 = """                <h2 className="mt-1 text-xl font-extrabold text-ink">{analysis.foodName}</h2>
                {analysis.alternativeNames && analysis.alternativeNames.length > 0 && (
                  <p className="text-xs font-semibold text-ink-soft">
                    Also known as: {analysis.alternativeNames.join(' · ')}
                  </p>
                )}
                <p className="text-sm text-ink-soft">{analysis.servingLabel}</p>"""
s2 = s2.replace(old3, new3)
open(p2, 'w', encoding='utf-8').write(s2)
print('page updated')
