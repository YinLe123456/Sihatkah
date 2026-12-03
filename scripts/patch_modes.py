p = 'supabase/functions/analyse-food/index.ts'
src = open(p, encoding='utf-8').read()

# 1. Barcode mode handler (after search mode)
old = """  if (body.consent !== true)
    return json({ error: 'User consent required for image processing' }, 403)"""
assert old in src
new = """  // --- Barcode lookup mode (no ILMU credits; manufacturer-declared data) ---
  if (body.mode === 'barcode') {
    const code = (body.barcode ?? '').replace(/\D/g, '')
    if (code.length < 8) return json({ error: 'Enter a valid barcode number.' }, 400)
    try {
      const hit = await offBarcodeLookup(code)
      if (!hit) return json({ found: false })
      const n = offNutrients(hit.product)
      return json({
        found: true,
        name: hit.name,
        brand: hit.product.brands ?? null,
        servingBasis: n.basis,
        servingG: n.servingG,
        per100: n.per100,
        perServing: n.perServing,
        provenance: 'manufacturer',
        source: `${hit.name} (Open Food Facts — manufacturer-declared)`,
      })
    } catch (err) {
      console.error('[OFF] barcode exception:', err)
      return json({ error: 'Barcode lookup failed. Please try again or scan the nutrition label.' }, 502)
    }
  }

  if (body.consent !== true)
    return json({ error: 'User consent required for image processing' }, 403)"""
src = src.replace(old, new)

# 2. Vision step: dishMatch skips for beverage/packaged categories; OFF used
#    for packaged products.
old2 = """    // ---- Step 2: regional whole-dish match (approved references first) ----
    const dishNames = [vision.food_name, ...vision.ingredients.map((i) => i.name)]
    const dishMatch = await regionalDishLookup(supabase, dishNames)"""
assert old2 in src
new2 = """    // ---- Category detection: beverages and packaged snacks use different
    // nutrition sources than prepared meals.
    const foodCategory = vision.food_category ?? 'meal'

    // ---- Step 2a: packaged product -> Open Food Facts (manufacturer data)
    if (foodCategory === 'packaged_snack') {
      const searchName = vision.product_name || vision.food_name
      const barcodeMatch = /barcode:(\d+)/.exec(vision.product_name ?? '')
      let hit = barcodeMatch ? await offBarcodeLookup(barcodeMatch[1]) : null
      if (!hit) hit = await offSearch(searchName)
      if (hit) {
        const n = offNutrients(hit.product)
        const per100 = n.per100
        return json({
          foodName: hit.product.product_name ?? vision.food_name,
          brand: hit.product.brands ?? vision.brand ?? null,
          foodCategory: 'packaged_snack',
          servingBasis: n.basis,
          servingGrams: n.servingG,
          servingLabel: hit.product.serving_size ?? vision.serving_label,
          alternativeNames: [],
          recognitionUncertainty: 'low',
          ingredients: vision.ingredients,
          questions: ['How much of the package did you consume? (e.g. 1/2 packet, 2 biscuits)'],
          nutritionPerServing: per100,
          perServing: n.perServing,
          sources: [`${hit.name} (Open Food Facts — manufacturer-declared)`],
          itemBreakdown: [{ name: hit.product.product_name ?? hit.name, weightUsedG: null, source: `${hit.name} (Open Food Facts — manufacturer-declared)`, kcalContribution: null, per100g: per100 }],
          matchedIngredients: 1,
          totalIngredients: 1,
          unmatchedIngredients: [],
          apiErrors: [],
          partialNotes: ['Manufacturer-declared values. Confirm the amount you actually consumed.'],
          partial: true,
          coverage: 1,
          confidence: { level: 'medium', score: 0.7, factors: 'manufacturer-declared data; consumption amount needs confirmation' },
          uncertainty: 'medium',
          provenance: 'manufacturer',
          disclaimer: 'Values are manufacturer-declared (Open Food Facts). Confirm the consumed amount before saving. Never use in place of medical or dietetic advice.',
          model: ILMU_VISION_MODEL,
        })
      }
      // OFF miss -> fall through to standard pipeline with a note.
      console.log('[OFF] no product match for', searchName)
    }

    // ---- Step 2: regional whole-dish match (approved references first) ----
    const dishNames = [vision.food_name, ...vision.ingredients.map((i) => i.name)]
    const dishMatch = foodCategory === 'beverage' || foodCategory === 'packaged_snack'
      ? null // beverages/packaged products skip regional whole-dish meal refs
      : await regionalDishLookup(supabase, dishNames)"""
src = src.replace(old2, new2)

# 3. Response: include category + provenance fields in main path too
old3 = "      foodName: vision.food_name,\n      alternativeNames:"
assert old3 in src
src = src.replace(old3, """      foodName: vision.food_name,
      foodCategory,
      provenance: 'database',
      alternativeNames:""")
open(p, 'w', encoding='utf-8').write(src)
print('modes + category routing added')
