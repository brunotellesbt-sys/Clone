import { airportSlots, invalidateAirportUsage, remainingEntryAllowance, rivalFrequency, slotOccupancy } from './airportInfrastructure'
import type { GameState } from './types'

export interface SlotOffer {
  airport: string
  companyId: string
  routeKey: string
  source: 'idle' | 'operation'
  price: number
  saleCount: number
}

function pairPrice(load: number, source: SlotOffer['source']) {
  let price = 375_000
  if (load > .95) price = 1_250_000 + (source === 'operation' ? 1_250_000 * (load - .95) / .05 : 0)
  else if (load > .8) price = 750_000 + 500_000 * (load - .8) / .15
  else if (load > .6) price += 375_000 * (load - .6) / .2
  return Math.round(price / 1000) * 1000
}

export function marketLoad(s: GameState, airport: string, slots = airportSlots(s, airport)) {
  const d = s.airportDevelopment?.[airport]
  if (!d) return slotOccupancy(slots)
  const history = d.slotLoad ?? []
  const missingDays = Math.min(28, Math.max(0, s.day - d.lastDay))
  const recent = history.slice(Math.max(0, history.length + missingDays - 28))
  const observations = history.length ? recent.length + missingDays : 0
  return observations ? recent.reduce((n, v) => n + v, 0) / (1000 * observations)
    : slotOccupancy(slots)
}

export function slotOffers(s: GameState, airport: string): SlotOffer[] {
  const d = s.airportDevelopment?.[airport]
  if (!d) return []
  const slots = airportSlots(s, airport)
  if (slots.capacity - Math.max(slots.reserved, slots.own) < 2) return []

  const sellers = s.competitors.map(company => ({
    company,
    routes: company.routes.filter(r => r.freq > 0 && (r.from === airport || r.to === airport))
      .map(route => ({route, flown: rivalFrequency(s, route)})),
  })).filter(seller => seller.routes.some(r => r.flown > 0))
  const operating = sellers.reduce((sum, seller) => sum + seller.routes.reduce((n, r) => n + 2 * r.flown, 0), 0)
  const localSpare = slots.capacity - Math.max(slots.reserved, slots.own) - operating
  const load = marketLoad(s, airport, slots)
  const offers: SlotOffer[] = []
  for (const {company, routes} of sellers) {
    let remaining = remainingEntryAllowance(d, company.id)
    let idle: string | undefined
    let active: string | undefined
    for (const {route, flown} of routes) {
      const pairs = Math.min(route.freq, Math.floor(remaining / 2))
      remaining -= 2 * pairs
      // Uma frequência programada, mas retida na outra ponta, pode ceder
      // seu par ocioso aqui. A sobra pública sem titular nunca gera oferta.
      if (localSpare >= 2 && pairs > flown) idle ??= route.key
      if (flown > 0) active ??= route.key
    }
    const routeKey = idle ?? active
    if (routeKey === undefined) continue
    const source = idle !== undefined ? 'idle' : 'operation'
    offers.push({airport, companyId: company.id, routeKey, source, price: pairPrice(load, source), saleCount: d.slotSales?.length ?? 0})
  }
  return offers.sort((a, b) => a.price - b.price || a.companyId.localeCompare(b.companyId))
}

export function buySlotPair(s: GameState, quote: SlotOffer): string | null {
  const offer = slotOffers(s, quote.airport).find(o => o.companyId === quote.companyId)
  if (!offer || offer.saleCount !== quote.saleCount || offer.price !== quote.price ||
      offer.source !== quote.source || offer.routeKey !== quote.routeKey)
    return 'A oferta mudou. Confira a cotação atual.'
  if (s.airline.cash < offer.price) return 'Caixa insuficiente para comprar o par de slots.'
  const d = s.airportDevelopment![offer.airport]
  const seller = s.competitors.find(c => c.id === offer.companyId)!
  const route = seller.routes.find(r => r.key === offer.routeKey)!
  const flown = rivalFrequency(s, route)
  const retainedToday = offer.source === 'operation' && route.freq > flown ? flown - 1 : undefined
  route.freq--
  if (route.freq === 0) seller.routes = seller.routes.filter(r => r !== route)
  s.airline.cash -= offer.price
  seller.cash += offer.price
  d.reserved += 2
  const sales = d.slotSales ??= []
  sales.push({companyId: seller.id, routeKey: route.key, source: offer.source, price: offer.price, day: s.day,
    ...(retainedToday !== undefined && {retainedToday})})
  invalidateAirportUsage(s)
  return null
}
