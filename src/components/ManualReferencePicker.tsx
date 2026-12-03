import { useState } from 'react'
import { Search, Plus } from 'lucide-react'
import { searchReferenceFoods, type FoodSearchHit } from '../services/foodAnalysis'

export interface PickedReference {
  description: string
  dataType: string
  per100g: FoodSearchHit['per100g']
}

/**
 * Manual nutrition reference search and selection for unmatched ingredients.
 * Searches USDA reference data (no AI/vision credits); the picked reference is
 * applied on the next recalculation via the pickedRefs payload.
 */
export default function ManualReferencePicker({
  ingredientName,
  onPick,
}: {
  ingredientName: string
  onPick: (pick: PickedReference) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState(ingredientName)
  const [results, setResults] = useState<FoodSearchHit[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function runSearch() {
    setLoading(true)
    setError(null)
    try {
      const hits = await searchReferenceFoods(query.trim() || ingredientName)
      setResults(hits)
      if (hits.length === 0) setError('No references found. Try a simpler term (e.g. "fish", "cabbage").')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400 bg-amber-50 text-xs font-bold text-amber-800"
      >
        <Search size={14} strokeWidth={2.2} aria-hidden="true" />
        No reference matched — search one manually
      </button>
    )
  }

  return (
    <div className="mt-1 w-full rounded-xl bg-white p-2 ring-1 ring-hairline">
      <div className="flex gap-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void runSearch()
            }
          }}
          aria-label={`Search nutrition reference for ${ingredientName}`}
          placeholder={`e.g. "${ingredientName.split(' ').pop()}"`}
          className="min-h-10 flex-1 rounded-lg border-2 border-hairline bg-white px-3 text-sm text-ink focus:border-ocean-600 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void runSearch()}
          disabled={loading}
          className="flex h-10 w-10 items-center justify-center rounded-lg bg-ocean-600 text-white disabled:opacity-50"
          aria-label="Search references"
        >
          <Search size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      {loading && <p className="mt-1 text-xs font-bold text-ink-soft">Searching…</p>}
      {error && <p className="mt-1 text-xs font-bold text-red-600">{error}</p>}
      {results && results.length > 0 && (
        <ul className="mt-1 max-h-40 overflow-y-auto">
          {results.map((r) => (
            <li key={r.description}>
              <button
                type="button"
                onClick={() => {
                  onPick({ description: r.description, dataType: r.dataType, per100g: r.per100g })
                  setOpen(false)
                }}
                className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-xs font-semibold text-ink hover:bg-ocean-50"
              >
                <span className="min-w-0 flex-1 truncate">
                  {r.description} <span className="text-ink-soft">({r.dataType})</span>
                  {r.per100g.kcal !== null && <span className="ml-1 text-ink-soft">{r.per100g.kcal} kcal/100g</span>}
                </span>
                <Plus size={14} strokeWidth={2.4} className="shrink-0 text-ocean-600" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-[11px] text-ink-soft">
        Picked reference is applied when you tap Recalculate. Values stay estimates.
      </p>
    </div>
  )
}
