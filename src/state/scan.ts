import type { Item, PlanResult, Profession } from '../domain/types.ts'
import { answerOf, targetStatus, type TargetStatus, type Verdict } from './answer.ts'
import { planWanted, type Planning } from './planning.ts'
import { dailyProfit, soldPerDay } from './profit.ts'
import { matches, termsOf } from './search.ts'

export interface ScanRow {
  item: Item
  profession: Profession | null
  level: number
  plan: PlanResult
  verdict: Verdict
  status: TargetStatus
  cost: number | null
  lowest: number | null
  sold: number | null
  listings: number
  margin: number | null
  marginPct: number | null
  /** Units sold per day on the world over the last 28 days. */
  soldPerDay: number | null
  /** Kina a day if every one of those sales were the player's. */
  perDay: number | null
}

export function scanCraftables(planning: Planning): ScanRow[] {
  const rows: ScanRow[] = []
  for (const craftable of planning.index.craftables) {
    const plan = planWanted(planning, new Map([[craftable.item.id, 1]]))
    if (!plan) continue
    const [target] = plan.targets
    const recipe = planning.catalog.recipes.get(target.root.recipeId)
    const quote = planning.market.get(craftable.item.id)
    const { verdict } = answerOf(plan, planning)
    rows.push({
      item: craftable.item,
      profession: recipe?.profession ?? craftable.profession,
      level: recipe?.masteryLevel ?? craftable.level,
      plan,
      verdict,
      status: targetStatus(target),
      cost: Number.isFinite(plan.cost) ? plan.cost : null,
      lowest: target.market?.lowest ?? null,
      sold: target.market?.soldAvg ?? null,
      listings: target.market?.listings ?? 0,
      margin: target.margin,
      marginPct: target.marginPct,
      soldPerDay: soldPerDay(quote),
      perDay: dailyProfit(target.unitCost, target.market?.lowest ?? null, quote, planning.options.taxRate),
    })
  }
  return rows
}

export type ScanKey = 'item' | 'cost' | 'lowest' | 'margin' | 'marginPct' | 'soldPerDay' | 'perDay'

export interface Sort<Key extends string> {
  key: Key
  direction: 'asc' | 'desc'
}

export type ScanSort = Sort<ScanKey>

export interface ScanQuery {
  profession: Profession | null
  name: string
  showHidden: boolean
  /** Leave out what sells less often than this many a day. 0 keeps everything, items without statistics included. */
  minSold: number
  sort: ScanSort
}

/** A sort the home sections rank by. */
export type RankSort = Sort<'margin' | 'perDay'>

export const DEFAULT_SCAN_SORT: RankSort = { key: 'margin', direction: 'desc' }
export const DAILY_SORT: RankSort = { key: 'perDay', direction: 'desc' }

const VALUE: Record<Exclude<ScanKey, 'item'>, (row: ScanRow) => number | null> = {
  cost: (row) => row.cost,
  lowest: (row) => row.lowest,
  margin: (row) => row.margin,
  marginPct: (row) => row.marginPct,
  soldPerDay: (row) => row.soldPerDay,
  perDay: (row) => row.perDay,
}

export function nextSort(sort: ScanSort, key: ScanKey): ScanSort {
  if (sort.key === key) return { key, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
  return { key, direction: key === 'item' ? 'asc' : 'desc' }
}

function compare(sort: ScanSort) {
  const sign = sort.direction === 'asc' ? 1 : -1
  const byName = (a: ScanRow, b: ScanRow) => a.item.name.localeCompare(b.item.name) || a.item.id - b.item.id
  if (sort.key === 'item') return (a: ScanRow, b: ScanRow) => sign * byName(a, b)
  const value = VALUE[sort.key]
  return (a: ScanRow, b: ScanRow) => {
    const x = value(a)
    const y = value(b)
    if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1
    return sign * (x - y) || byName(a, b)
  }
}

export const sortScan = (rows: readonly ScanRow[], sort: ScanSort): ScanRow[] => [...rows].sort(compare(sort))

// counts holds the rows each profession would show under the same name filter; null counts them all.
export function viewScan(rows: readonly ScanRow[], { profession, name, showHidden, minSold, sort }: ScanQuery) {
  const terms = termsOf(name)
  const named = rows.filter((row) => matches(row.item.name, terms) && (minSold === 0 || (row.soldPerDay ?? 0) >= minSold))
  const visible = (row: ScanRow) => showHidden || row.status === 'ready'
  const counts = new Map<Profession | null, number>([[null, 0]])
  for (const row of named.filter(visible)) {
    counts.set(null, (counts.get(null) ?? 0) + 1)
    if (row.profession) counts.set(row.profession, (counts.get(row.profession) ?? 0) + 1)
  }
  const matching = named.filter((row) => profession === null || row.profession === profession)
  const hidden = matching.filter((row) => row.status !== 'ready').length
  return { rows: sortScan(matching.filter(visible), sort), hidden, counts }
}

/** The first `count` craftable rows under `sort`, without the ones that have no value for it or would lose Kina. */
export const bestRows = (rows: readonly ScanRow[], count: number, sort: RankSort): ScanRow[] =>
  sortScan(rows.filter((row) => row.status === 'ready' && (VALUE[sort.key](row) ?? 0) > 0), sort).slice(0, count)
