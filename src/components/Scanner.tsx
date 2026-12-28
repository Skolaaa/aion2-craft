import { useDeferredValue, useMemo, useState } from 'react'
import type { ItemId, Profession } from '../domain/types.ts'
import { plural, taxLabel } from '../state/format.ts'
import type { Planning } from '../state/planning.ts'
import { DAILY_SORT, DEFAULT_SCAN_SORT, nextSort, viewScan, type ScanSort } from '../state/scan.ts'
import { PROFESSIONS } from '../state/setup.ts'
import type { Freshness } from '../state/useFreshness.ts'
import { useNarrow } from '../state/useNarrow.ts'
import { useScan } from '../state/useScan.ts'
import { Button } from './Button.tsx'
import { PriceStatus } from './PriceStatus.tsx'
import { Segmented } from './Segmented.tsx'
import { ScanTable } from './ScanTable.tsx'

const RAIL: readonly { id: Profession | null; label: string }[] = [{ id: null, label: 'All professions' }, ...PROFESSIONS]

const SALES = [
  { value: 0, label: 'any' },
  { value: 1 / 7, label: '1 a week' },
  { value: 1, label: '1 a day' },
  { value: 10, label: '10 a day' },
] as const

interface Props {
  planning: Planning
  freshness: Freshness
  onOpen(itemId: ItemId): void
}

export function Scanner({ planning, freshness, onOpen }: Props) {
  const { world, options } = planning
  const rows = useScan(planning)
  const [profession, setProfession] = useState<Profession | null>(null)
  const [name, setName] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [sort, setSort] = useState<ScanSort>(DEFAULT_SCAN_SORT)
  const [minSold, setMinSold] = useState<number>(0)
  const narrow = useNarrow()
  const filter = useDeferredValue(name)
  const view = useMemo(() => viewScan(rows, { profession, name: filter, showHidden, minSold, sort }), [rows, profession, filter, showHidden, minSold, sort])

  const hiddenNote = view.hidden > 0 && (
    <p className="hidden-note meta">
      <span>
        {view.hidden} {plural(view.hidden, 'recipe needs', 'recipes need')} a price or more mastery
        {showHidden ? '.' : ' and stay hidden.'}
      </span>
      <Button className="button-small" aria-pressed={showHidden} onClick={() => setShowHidden((shown) => !shown)}>
        {showHidden ? 'Hide them' : 'Show them'}
      </Button>
    </p>
  )

  return (
    <section className="stack scanner" aria-labelledby="scanner-title">
      <div className="stack-tight">
        <h1 className="section-title" id="scanner-title"><span>Every recipe on {world.name}</span></h1>
        {!narrow && (
          <>
            <p className="meta">Margins after {taxLabel(options.taxRate)} tax at your mastery. Click a row to open it in the calculator. Kina / day is what the world's whole trade over 28 days would bring you, at the lower of the listing and the average sale, so treat it as a ceiling.</p>
            <PriceStatus freshness={freshness} worldName={world.name} />
          </>
        )}
      </div>

      <div className="scan-layout">
        <div className="rail" role="group" aria-label="Profession">
          {RAIL.map((entry) => (
            <button key={entry.label} type="button" className="rail-item" aria-pressed={profession === entry.id} onClick={() => setProfession(entry.id)}>
              <span>{entry.label}</span>
              <span className="rail-count">{view.counts.get(entry.id) ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="stack scan-main">
          <div className="scan-tools">
            <label className="lookup lookup-small">
              <span className="lookup-key">name</span>
              <input
                className="lookup-input"
                type="search"
                aria-label="Filter recipes by name"
                autoComplete="off"
                spellCheck={false}
                placeholder="filter recipes"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <div className="scan-filter">
              <span className="lookup-key">sells at least</span>
              <Segmented label="Sells at least" options={SALES} value={minSold} onChange={setMinSold} />
            </div>
            {narrow && (
              <div className="scan-filter">
                <span className="lookup-key">rank by</span>
                <Segmented
                  label="Rank by"
                  options={[{ value: 'margin', label: 'margin' }, { value: 'perDay', label: 'Kina a day' }]}
                  value={sort.key === 'perDay' ? 'perDay' : 'margin'}
                  onChange={(key) => setSort(key === 'perDay' ? DAILY_SORT : DEFAULT_SCAN_SORT)}
                />
              </div>
            )}
            {!narrow && hiddenNote}
          </div>

          <ScanTable
            label={`Every recipe on ${world.name}`}
            rows={view.rows}
            onOpen={onOpen}
            sort={sort}
            onSort={(key) => setSort((previous) => nextSort(previous, key))}
            empty={freshness.pending ? 'Prices are loading.' : 'No recipe matches these filters.'}
          />
          {narrow && hiddenNote}
        </div>
      </div>
    </section>
  )
}
