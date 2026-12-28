import type { Catalog, ItemId, MarketQuote, PlanResult, StepPlan } from '../domain/types.ts'
import { childStep } from './answer.ts'
import { isFiniteNumber, isRecord, type Parse } from './usePersistentState.ts'

/** The game's sales statistics cover this many days. */
export const SALES_DAYS = 28

/** Units sold per day on the world, or null when the exchange has no statistics for the item. */
export const soldPerDay = (quote: MarketQuote | undefined): number | null =>
  quote === undefined || quote.unitsSold === null ? null : quote.unitsSold / SALES_DAYS

/** A day's sales for a cell: whole from ten up, else a tenth, and never a rounded-down zero. */
export function salesLabel(perDay: number): string {
  if (perDay === 0) return '0'
  if (perDay < 0.1) return '<0.1'
  return perDay.toLocaleString('en-US', { maximumFractionDigits: perDay < 10 ? 1 : 0 })
}

/**
 * The Kina a day the world's whole trade in the item would bring, or null when nothing sold.
 * It sells at the lower of `lowest` and the 28-day average, since one high listing is not what buyers pay.
 */
export function dailyProfit(unitCost: number, lowest: number | null, quote: MarketQuote | undefined, taxRate: number): number | null {
  const perDay = soldPerDay(quote)
  if (!perDay || lowest === null || !Number.isFinite(unitCost)) return null
  const price = Math.min(lowest, quote?.soldAvg ?? lowest)
  return (price * (1 - taxRate) - unitCost) * perDay
}

/** The lowest whole-Kina listing price that covers `unitCost` after tax. */
export const breakEven = (unitCost: number, taxRate: number): number => Math.max(0, Math.ceil(unitCost / (1 - taxRate) - 1e-6))

export interface Ceiling {
  itemId: ItemId
  unit: number
  /** The unit price at which the plan's margin reaches zero, everything else unchanged. Not positive when even free units would not save it. */
  max: number
  /** How far the price can rise, as a fraction of today's. Negative when it has to fall. */
  room: number
}

/** The most each bought material may cost before the plan stops paying, tightest first. Empty without a margin. */
export function priceCeilings(plan: PlanResult): Ceiling[] {
  const margin = plan.targets.reduce<number | null>((sum, target) => (sum === null || target.margin === null ? null : sum + target.margin), 0)
  if (margin === null) return []
  return plan.shopping
    .flatMap(({ itemId, expected, owned, unit }) => {
      const units = expected - owned
      if (units <= 1e-9 || unit <= 0) return []
      const max = unit + margin / units
      return [{ itemId, unit, max, room: max / unit - 1 }]
    })
    .sort((a, b) => Math.abs(a.room) - Math.abs(b.room))
}

/** The most units whose cost stays within `budget`, from 0 to `most`. `costOf` must not fall as units rise. */
export function affordable(budget: number, costOf: (units: number) => number, most: number): number {
  const fits = (units: number) => costOf(units) <= budget + 1e-6
  if (!fits(1)) return 0
  let low = 1
  let high = 2
  while (high <= most && fits(high)) {
    low = high
    high *= 2
  }
  high = Math.min(high, most + 1)
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle
  }
  return low
}

/** Expected attempts at the crafting station over every step. A Substance Morph is not a craft, so it is left out. */
export function craftAttempts(plan: PlanResult, catalog: Catalog): number {
  const count = (step: StepPlan): number =>
    (catalog.recipes.get(step.recipeId)?.section === 'conversion' ? 0 : step.attempts) +
    step.materials.reduce((sum, { acquisition }) => {
      const child = childStep(acquisition)
      return child ? sum + count(child) : sum
    }, 0)
  return plan.targets.reduce((sum, { root }) => sum + count(root), 0)
}

export function duration(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 90) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60).toLocaleString('en-US')} h${rest === 0 ? '' : ` ${rest} min`}`
}

/** What the sell tab remembers. No source publishes how long a craft takes, so `seconds` stays null until the player times one. */
export interface SellInputs {
  budget: number | null
  seconds: number | null
}

export const DEFAULT_SELL: SellInputs = { budget: null, seconds: null }
export const MAX_SECONDS = 3600

export const parseSellInputs: Parse<SellInputs> = (raw) => {
  if (!isRecord(raw)) return null
  const { budget, seconds } = raw
  return {
    budget: isFiniteNumber(budget) && budget > 0 ? budget : null,
    seconds: isFiniteNumber(seconds) && seconds > 0 && seconds <= MAX_SECONDS ? seconds : null,
  }
}
