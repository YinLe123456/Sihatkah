import io

p = 'src/pages/DiaryPage.tsx'
s = io.open(p, encoding='utf-8').read()

# ============ 1. Replace old glance card with nutrition overview + alerts + meal sections ============
old_glance = """        {/* Daily overview */}
        <section aria-label="Your day at a glance">
          <div className="rounded-card bg-peach-50 p-5">
            <h2 className="text-lg font-extrabold text-ink">Your day at a glance</h2>
            {dayRecords.length === 0 ? (
              <p className="mt-2 text-base leading-relaxed text-ink">
                Nothing recorded for this day yet.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-white/70 px-2 py-3">
                  <p className="text-2xl font-extrabold text-ink">{mealsCount}</p>
                  <p className="text-xs font-bold leading-tight text-ink-soft">meals recorded</p>
                </div>
                <div className="rounded-2xl bg-white/70 px-2 py-3">
                  <p className="text-2xl font-extrabold text-ink">{medsTaken}</p>
                  <p className="text-xs font-bold leading-tight text-ink-soft">doses taken</p>
                </div>
                <div className="rounded-2xl bg-white/70 px-2 py-3">
                  <p className="text-2xl font-extrabold text-ink">{healthCount}</p>
                  <p className="text-xs font-bold leading-tight text-ink-soft">measurements</p>
                </div>
              </div>
            )}
          </div>
        </section>"""

new_glance = """        {/* Daily nutrition overview (same components as Home) */}
        <section aria-label="Nutrition overview for the selected day">
          <div className="rounded-card bg-white p-4 shadow-card">
            <div className="flex items-center gap-3">
              <CalorieRing recorded={kcalRounded} target={calorieTarget} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-ink-soft">
                  {calorieTarget
                    ? `${Math.abs(calorieTarget - kcalRounded)} kcal ${kcalRounded > calorieTarget ? 'above' : 'remaining'}`
                    : 'No calorie target configured'}
                </p>
                <p className="text-xs font-bold text-ink-soft">
                  {mealsCount} meal{mealsCount === 1 ? '' : 's'} · {medsTaken} dose{medsTaken === 1 ? '' : 's'} ·{' '}
                  {healthCount} measurement{healthCount === 1 ? '' : 's'}
                </p>
                {!totals.incomplete && (
                  <p className="mt-1 text-[11px] font-bold text-ink-soft">
                    Some meals lack estimated nutrition — totals may be incomplete.
                  </p>
                )}
              </div>
            </div>
            {dayRecords.length === 0 && (
              <p className="mt-2 text-center text-sm font-bold text-ink-soft">
                Nothing recorded for this day yet.
              </p>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-ocean-50 py-3">
              <NutrientColumn label="Carbs (g)" value={totals.carbs} />
              <NutrientColumn label="Sugar (g)" value={totals.sugar} />
              <NutrientColumn label="Sodium (mg)" value={totals.sodium} />
            </div>
            <p className="mt-2 text-[11px] font-bold text-ink-soft">
              Estimated from simulated food scans — not a measurement. Sources: AI Food Scan or manual entry.
            </p>
          </div>
        </section>

        {/* Applicable nutrition awareness alerts */}
        {nutritionAlerts.length > 0 && (
          <section aria-label="Nutrition awareness">
            <div className="flex flex-col gap-3">
              {nutritionAlerts.map((a) => (
                <AlertCard key={a.title} title={a.title} body={a.body} />
              ))}
            </div>
          </section>
        )}"""

assert old_glance in s
s = s.replace(old_glance, new_glance)

# ============ 2. Add meal-type sections before the timeline ============
meal_sections = """        {/* Meals by type */}
        <section aria-label="Meals for this day">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Meals</h2>
            <Link to="/food-scan" className="text-xs font-bold text-ocean-600">
              Scan Meal &rarr;
            </Link>
          </div>
          {(['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const).map((mealType) => {
            const mealRecords = dayRecords.filter(
              (r) => r.category === 'meal' && (r.context ?? '').toLowerCase().includes(mealType.toLowerCase().replace('snacks', 'snack')),
            )
            return (
              <div key={mealType} className="mb-3">
                <p className="mb-1.5 text-sm font-extrabold text-ink">{mealType}</p>
                {mealRecords.length === 0 ? (
                  <div className="flex items-center justify-between rounded-2xl border-2 border-dashed border-hairline bg-white px-4 py-3">
                    <span className="text-sm text-ink-soft">Not recorded</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRecord(undefined)
                        setSheetOpen(true)
                      }}
                      className="min-h-10 text-xs font-bold text-ocean-600"
                    >
                      Add Meal
                    </button>
                  </div>
                ) : (
                  mealRecords.map((record) => (
                    <div
                      key={record.id}
                      className="mb-2 rounded-2xl border-2 border-hairline bg-white p-3.5"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-ink">{record.title}</p>
                          <p className="text-xs text-ink-soft">
                            {record.time}
                            {record.value ? ` · ${record.value}` : ''}
                          </p>
                          {record.nutrition ? (
                            <p className="mt-0.5 text-[11px] font-bold text-ink">
                              {record.nutrition.kcal} kcal est.
                              {record.nutrition.carbs != null && ` · ${record.nutrition.carbs} g carbs`}
                              <span className="font-semibold text-ink-soft"> (simulated estimate)</span>
                            </p>
                          ) : (
                            <p className="mt-0.5 text-[11px] font-bold text-ink-soft">
                              Nutrition unavailable
                            </p>
                          )}
                          {record.description && (
                            <p className="mt-0.5 break-words text-xs text-ink-soft">{record.description}</p>
                          )}
                          <span className="mt-1 inline-block rounded-full bg-ocean-50 px-2 py-0.5 text-[10px] font-bold text-ocean-600">
                            {record.method === 'voice' ? 'Voice' : record.method === 'ai' ? 'AI Food Scan' : 'Manual'}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Actions for ${record.title}`}
                          onClick={() => setDetailRecord(record)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                        >
                          <MoreVertical size={18} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )
          })}
        </section>

"""
timeline_anchor = """        {/* Timeline / empty state */}
        <section aria-label="Health timeline">"""
assert timeline_anchor in s
s = s.replace(timeline_anchor, meal_sections + timeline_anchor)

# ============ 3. Meal card in timeline: richer info (portion/method) ============
s = s.replace(
    """                              <p className="mt-0.5 break-words text-sm leading-snug text-ink-soft">
                                {record.description}
                              </p>""",
    """                              <p className="mt-0.5 break-words text-sm leading-snug text-ink-soft">
                                {record.description}
                              </p>
                              {record.nutrition && (
                                <p className="mt-1 break-words text-xs font-bold text-ink">
                                  {record.nutrition.kcal} kcal est.
                                  {record.nutrition.carbs != null && ` · ${record.nutrition.carbs} g carbs`}
                                  {record.nutrition.sodium != null && ` · ${record.nutrition.sodium} mg sodium`}
                                  <span className="ml-1 font-semibold text-ink-soft">(simulated estimates)</span>
                                </p>
                              )}
                              {record.category === 'meal' && !record.nutrition && (
                                <p className="mt-1 text-xs font-bold text-ink-soft">
                                  Nutrition information unavailable
                                </p>
                              )}
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-ocean-50 px-2 py-0.5 text-[11px] font-bold text-ocean-600">
                                {record.method === 'voice'
                                  ? 'Voice'
                                  : record.method === 'ai'
                                    ? 'AI Food Scan'
                                    : 'Manual'}
                              </span>""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('part2 ok')
