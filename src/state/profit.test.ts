import { describe, expect, it } from 'vitest'
import type { MarketQuote, PlanResult, TargetPlan } from '../domain/types.ts'
import { parseQuote } from '../market/exchangeClient.ts'
import { affordable, breakEven, dailyProfit, duration, parseSellInputs, priceCeilings, salesLabel, soldPerDay } from './profit.ts'

const quote = (more: Partial<MarketQuote> = {}): MarketQuote => ({ lowest: 1000, listings: 1, soldAvg: 800, unitsSold: 56, capturedAt: '', ...more })

describe('daily profit', () => {
  it('sells a day of the 28-day volume at the average when that is under the listing', () => {
    // (800 * 0.9 - 500) * 2
    expect(dailyProfit(500, 1000, quote(), 0.1)).toBeCloseTo(440)
    expect(dailyProfit(500, 700, quote(), 0.1)).toBeCloseTo(260)
  })

  it('is unknown without sales, statistics, a listing or a cost', () => {
    expect(dailyProfit(500, 1000, quote({ unitsSold: 0 }), 0.1)).toBeNull()
    expect(dailyProfit(500, 1000, quote({ unitsSold: null }), 0.1)).toBeNull()
    expect(dailyProfit(500, null, quote(), 0.1)).toBeNull()
    expect(dailyProfit(Infinity, 1000, quote(), 0.1)).toBeNull()
    expect(soldPerDay(undefined)).toBeNull()
  })

  it('never labels a rare sale as zero', () => {
    expect([0, 1 / 28, 3.21, 1234.5].map(salesLabel)).toEqual(['0', '<0.1', '3.2', '1,235'])
  })
})

describe('breakEven', () => {
  it('is the lowest whole price that covers the cost after tax', () => {
    expect(breakEven(900, 0.1)).toBe(1000)
    const price = breakEven(777, 0.05)
    expect(price * 0.95).toBeGreaterThanOrEqual(777)
    expect((price - 1) * 0.95).toBeLessThan(777)
  })
})

describe('priceCeilings', () => {
  const plan = (margin: number | null) =>
    ({
      targets: [{ margin } as TargetPlan],
      shopping: [
        { itemId: 1, expected: 12, owned: 2, unit: 10, subtotal: 100, depth: null },
        { itemId: 2, expected: 1, owned: 0, unit: 500, subtotal: 500, depth: null },
      ],
    }) as unknown as PlanResult

  it('spreads the margin over the units bought beyond stock, tightest first', () => {
    expect(priceCeilings(plan(100)).map(({ itemId, max }) => [itemId, max])).toEqual([[2, 600], [1, 20]])
  })

  it('goes under the current price on a loss, and is empty without a margin', () => {
    expect(priceCeilings(plan(-50)).map(({ max }) => max)).toEqual([450, 5])
    expect(priceCeilings(plan(null))).toEqual([])
  })
})

describe('affordable', () => {
  it('finds the largest quantity within the budget', () => {
    const cost = (units: number) => units * 7
    for (const budget of [6, 7, 13, 14, 700, 705]) expect(affordable(budget, cost, 1000)).toBe(Math.floor(budget / 7))
    expect(affordable(1e9, cost, 1000)).toBe(1000)
    expect(affordable(100, () => Infinity, 1000)).toBe(0)
  })
})

describe('inputs and labels', () => {
  it('reads durations', () => {
    expect([45, 120, 5400, 7260].map(duration)).toEqual(['45 s', '2 min', '1 h 30 min', '2 h 1 min'])
  })

  it('drops stored values it cannot use', () => {
    expect(parseSellInputs({ budget: -1, seconds: 12 })).toEqual({ budget: null, seconds: 12 })
    expect(parseSellInputs('x')).toBeNull()
  })

  it('keeps a price whose sales count is missing or unreadable', () => {
    const raw = { item_key: 5, price: 10, listings: 1, sold_avg_price: null, captured_at: 'now' }
    expect(parseQuote({ ...raw, units_sold: 28 })[1].unitsSold).toBe(28)
    expect(parseQuote(raw)[1]).toMatchObject({ lowest: 10, unitsSold: null })
    expect(parseQuote({ ...raw, units_sold: 'many' })[1]).toMatchObject({ lowest: 10, unitsSold: null })
  })
})
