import { useDeferredValue, useMemo, useState } from 'react'
import type { PlanResult, TargetPlan } from '../domain/types.ts'
import { itemName } from '../state/craftables.ts'
import { decimal, kina, percent, plural, signedKina, taxLabel, toneOf } from '../state/format.ts'
import { planWanted, type Planning } from '../state/planning.ts'
import {
  affordable, breakEven, craftAttempts, DEFAULT_SELL, duration, MAX_SECONDS, parseSellInputs, priceCeilings, SALES_DAYS, salesLabel, soldPerDay, type Ceiling,
} from '../state/profit.ts'
import { MAX_QUANTITY } from '../state/target.ts'
import { usePersistentState } from '../state/usePersistentState.ts'
import type { OwnedStock } from '../state/useOwned.ts'
import type { Sources } from '../state/useSources.ts'
import { Button } from './Button.tsx'
import { HeatChip } from './HeatChip.tsx'
import { ItemCell } from './ItemCell.tsx'
import { NumberCell } from './NumberCell.tsx'
import { PriceCell } from './PriceCell.tsx'
import { Table, type Column } from './Table.tsx'

interface Props {
  plan: PlanResult
  target: TargetPlan
  planning: Planning
  owned: OwnedStock
  sources: Sources
  onQuantity?(quantity: number): void
}

interface PriceRow {
  key: string
  label: string
  note: string
  price: number | null
}

/** What to list the item for, how many a budget makes, and how far each material's price can move before the craft stops paying. */
export function SellPanel({ plan, target, planning, owned, sources, onQuantity }: Props) {
  const { catalog, options, market, world, prices } = planning
  const { taxRate } = options
  const { itemId, quantity, unitCost } = target
  const [tried, setTried] = useState<number | null>(null)
  const name = itemName(catalog, itemId)
  const quote = market.get(itemId)

  if (!Number.isFinite(unitCost)) return <p className="meta">These figures need a craft cost first. The sentence above says what is missing.</p>

  const own = prices.quote(itemId).kind === 'manual'
  const rows: PriceRow[] = [
    { key: 'even', label: 'Break even', note: `covers the expected cost after ${taxLabel(taxRate)} tax`, price: breakEven(unitCost, taxRate) },
    ...(quote && quote.soldAvg !== null ? [{ key: 'average', label: 'Average sale', note: `over the last ${SALES_DAYS} days`, price: quote.soldAvg }] : []),
    ...(target.market ? [{ key: 'lowest', label: own ? 'Your price' : 'Lowest listing', note: own ? 'the one you entered' : 'to sell first, list just under it', price: target.market.lowest }] : []),
    { key: 'tried', label: 'Try a price', note: 'only here, nothing else changes', price: tried },
  ]
  const each = (price: number) => price * (1 - taxRate) - unitCost

  const columns: Column<PriceRow>[] = [
    {
      key: 'at',
      header: 'Sell at',
      render: (row) => (
        <div className="item-text">
          <span>{row.label}</span>
          <span className="meta">{row.note}</span>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'List price',
      numeric: true,
      render: (row) =>
        row.key === 'tried' ? (
          <PriceCell itemName={name} unit={tried} own={tried !== null} onSave={setTried} trigger={tried === null ? 'enter one' : undefined} />
        ) : (
          row.price !== null && kina(row.price)
        ),
    },
    { key: 'net', header: 'After tax', numeric: true, hideNarrow: true, render: (row) => row.price !== null && kina(row.price * (1 - taxRate)) },
    {
      key: 'margin',
      header: quantity > 1 ? 'Margin each' : 'Margin',
      numeric: true,
      render: (row) => row.price !== null && <span className={toneOf(each(row.price), 'kina')}>{signedKina(each(row.price))}</span>,
    },
    {
      key: 'pct',
      header: 'Margin %',
      numeric: true,
      hideNarrow: true,
      render: (row) => row.price !== null && unitCost > 0 && <HeatChip marginPct={each(row.price) / unitCost} />,
    },
    ...(quantity > 1
      ? [{ key: 'all', header: `For ${kina(quantity)}`, numeric: true, hideNarrow: true, render: (row: PriceRow) => row.price !== null && signedKina(each(row.price) * quantity) }]
      : []),
  ]

  const perDay = soldPerDay(quote)
  const sales =
    perDay === null
      ? `aion2.exchange has no sales figures for this item on ${world.name}.`
      : perDay === 0
        ? `None sold on ${world.name} in the last ${SALES_DAYS} days, so a listing may sit.`
        : `${kina(perDay * SALES_DAYS)} sold on ${world.name} in the last ${SALES_DAYS} days, ${salesLabel(perDay)} a day.${
            quantity / perDay >= 1.5 ? ` Your ${kina(quantity)} ${plural(quantity, 'is', 'are')} about ${kina(quantity / perDay)} days of that.` : ''
          }`

  return (
    <div className="stack">
      <div className="stack-tight">
        <p className="meta">{sales}</p>
        <Table className="sell-table" label="What to list it for" columns={columns} rows={rows} rowKey={(row) => row.key} />
      </div>
      <Run plan={plan} target={target} planning={planning} owned={owned} sources={sources} onQuantity={onQuantity} />
      <Ceilings plan={plan} planning={planning} />
    </div>
  )
}

const parseWhole = (max: number) => (text: string) => {
  const value = Math.round(Number(text))
  return value > 0 && value <= max ? value : null
}

/** The run behind the plan: how many a budget makes, and what the time at the station earns. */
function Run({ plan, target, planning, owned, sources, onQuantity }: Props) {
  const [inputs, update] = usePersistentState('sell', DEFAULT_SELL, parseSellInputs)
  const { budget, seconds } = inputs
  const { itemId, quantity, margin } = target
  const deferred = useDeferredValue(planning)
  const made = useMemo(() => {
    if (budget === null) return null
    const costOf = (units: number) => planWanted(deferred, new Map([[itemId, units]]), owned.counts, sources.choices)?.cost ?? Infinity
    const units = affordable(budget, costOf, MAX_QUANTITY)
    return { units, cost: units === 0 ? costOf(1) : costOf(units) }
  }, [budget, deferred, itemId, owned.counts, sources.choices])

  const attempts = craftAttempts(plan, planning.catalog)
  const time = seconds === null ? null : attempts * seconds

  return (
    <section className="stack-tight" aria-labelledby="run-title">
      <h3 className="section-title" id="run-title"><span>Your run</span></h3>
      <dl className="run">
        <div className="run-row">
          <dt>Budget</dt>
          <dd>
            <PriceCell
              itemName="the budget"
              unit={budget}
              own={budget !== null}
              onSave={(next) => update((previous) => ({ ...previous, budget: next }))}
              trigger={budget === null ? 'enter Kina' : kina(budget)}
            />
          </dd>
          <dd className="meta">
            {made === null
              ? 'How many your Kina would make, at the expected cost.'
              : made.units === 0
                ? `Not enough for one, which costs ${kina(made.cost)} Kina on average.`
                : `Makes ${kina(made.units)}${made.units === MAX_QUANTITY ? ' or more' : ''} for ${kina(Math.max(0, made.cost))} Kina on average. A bad streak costs more.`}
          </dd>
          {made !== null && made.units > 0 && made.units !== quantity && onQuantity && (
            <dd><Button className="button-small" onClick={() => onQuantity(made.units)}>Set quantity to {kina(made.units)}</Button></dd>
          )}
        </div>
        <div className="run-row">
          <dt>Seconds per attempt</dt>
          <dd>
            <NumberCell
              className="input-exp"
              label="Seconds one craft attempt takes you"
              placeholder="enter"
              max={MAX_SECONDS}
              shown={seconds}
              current={seconds}
              parse={parseWhole(MAX_SECONDS)}
              onSave={(next) => update((previous) => ({ ...previous, seconds: next }))}
            />
          </dd>
          <dd className="meta">
            {time === null
              ? 'Time one in game to see Kina per hour. Nobody publishes craft times.'
              : `${decimal(attempts, 1)} ${plural(attempts, 'attempt', 'attempts')} over every step take ${duration(time)}${
                  margin === null || time <= 0 ? '.' : `, ${signedKina((margin / time) * 3600)} Kina per hour at the station.`
                }`}
          </dd>
        </div>
      </dl>
    </section>
  )
}

function Ceilings({ plan, planning }: { plan: PlanResult; planning: Planning }) {
  const { catalog } = planning
  const rows = priceCeilings(plan)
  if (rows.length === 0) return null
  const pays = rows[0].max >= rows[0].unit
  const columns: Column<Ceiling>[] = [
    { key: 'item', header: 'Material', render: (row) => <ItemCell item={catalog.items.get(row.itemId)} /> },
    { key: 'unit', header: 'Now', numeric: true, hideNarrow: true, render: (row) => kina(row.unit) },
    { key: 'max', header: 'Pay up to', numeric: true, render: (row) => (row.max < 1 ? <span className="meta">not enough alone</span> : kina(Math.floor(row.max))) },
    { key: 'room', header: 'Room', numeric: true, render: (row) => (row.max < 1 ? null : <span className={toneOf(row.room, 'fraction')}>{percent(row.room, 0, true)}</span>) },
  ]
  return (
    <section className="stack-tight" aria-labelledby="ceilings-title">
      <h3 className="section-title" id="ceilings-title"><span>Most to pay</span></h3>
      <p className="meta">
        {pays
          ? 'The unit price at which selling at the lowest listing stops paying, one material at a time. The tightest is first.'
          : 'Selling at the lowest listing loses Kina now. This is the unit price each material would have to fall to on its own.'}
      </p>
      <Table label="Most to pay" columns={columns} rows={rows} rowKey={(row) => String(row.itemId)} />
    </section>
  )
}
