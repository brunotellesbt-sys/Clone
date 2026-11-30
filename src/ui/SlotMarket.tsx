import { useState } from 'react'
import { airportSlots } from '../game/airportInfrastructure'
import { AIRPORT_BY_IATA } from '../game/data/airports'
import { buySlotPair, marketLoad, slotOffers, type SlotOffer } from '../game/slotMarket'
import { useGame } from '../store/useGame'
import { BuscaAeroporto } from './components/BuscaAeroporto'
import { Card, Modal } from './components/Bits'

const priceFormat = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'USD', maximumFractionDigits: 0})

export function SlotMarket({airport, onSelect}: {airport: string; onSelect: (id: string) => void}) {
  const {state, act, toast} = useGame()
  const [quote, setQuote] = useState<SlotOffer | null>(null)
  const slots = airportSlots(state, airport)
  const offers = slotOffers(state, airport)
  const sellerName = (id: string) => state.competitors.find(c => c.id === id)?.name ?? id
  function purchase(offer: SlotOffer) {
    const error = act(s => buySlotPair(s, offer))
    setQuote(null)
    if (error) toast(error, 'error')
    else toast(`Par adquirido em ${airport} por ${priceFormat.format(offer.price)}.`)
  }

  return <Card title="Mercado de slots">
    <BuscaAeroporto placeholder="Buscar aeroporto por sigla ou cidade" onPick={onSelect} />
    <h3>{airport} · {AIRPORT_BY_IATA[airport].city}</h3>
    <p><b>{slots.free} slots livres para sua malha no dia de pico</b> · {slots.reserved} reservados para você · {slots.capacity} movimentos por dia no aeroporto</p>
    {state.airportDevelopment?.[airport]?.work && <p className="alerta">Durante a obra, o par adquirido acrescenta 1 movimento diário à sua reserva efetiva. Ao término, passa a valer 2.</p>}
    {offers.length === 0 ? <p>Sem oferta no momento.</p> : <>
        <p className="muted">Cada par garante dois movimentos por dia neste aeroporto. O preço considera uma ocupação de {Math.round(100 * marketLoad(state, airport, slots))}% em até 28 dias.</p>
        <ul className="slot-offers">{offers.map(offer => <li key={offer.companyId}>
          <div><b>{sellerName(offer.companyId)}</b><br /><small>{offer.source === 'idle' ? 'Par programado ocioso' : 'Retira uma frequência diária'} · 2 slots/dia</small></div>
          <button className="btn sm" aria-label={`Comprar par de ${sellerName(offer.companyId)} por ${priceFormat.format(offer.price)}`}
            onClick={() => setQuote(offer)}>Comprar por {priceFormat.format(offer.price)}</button>
        </li>)}</ul>
      </>}
    {quote && <Modal title="Confirmar compra de slots" onClose={() => setQuote(null)}>
      <p>Comprar de <b>{sellerName(quote.companyId)}</b> um par diário em <b>{airport}</b> por <b>{priceFormat.format(quote.price)}</b>?</p>
      {state.airline.cash < quote.price && <p className="bad">Caixa insuficiente para esta compra.</p>}
      <button className="btn primary" disabled={state.airline.cash < quote.price} onClick={() => purchase(quote)}>Confirmar compra</button>
    </Modal>}
  </Card>
}
