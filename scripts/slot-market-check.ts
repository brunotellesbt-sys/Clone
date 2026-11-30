import assert from 'node:assert/strict'
import { airportSlots, invalidateAirportUsage, recordAirportDay, rivalFrequency } from '../src/game/airportInfrastructure'
import { newGame, openRoute } from '../src/game/engine'
import { buySlotPair, slotOffers } from '../src/game/slotMarket'
import { exportSaveFile, importSaveFile } from '../src/game/save'

const s = newGame({name: 'Mercado', code: 'MS', hub: 'GRU', seed: 18, densidade: 'enxuta'})
const [first, second] = s.competitors
function route(to: string, freq: number) {
  return {key: `ANF>${to}`, from: 'ANF', to, freq, seats: 140, fare: 1, quality: 1}
}
s.competitors = [
  {...first, id: 'a', routes: [route('SCL', 2)]},
  {...second, id: 'b', routes: [route('LIM', 3)]},
]
s.airline.cash = 20e6
const d = s.airportDevelopment!.ANF
Object.assign(d, {capacity: 10, reserved: 0})
invalidateAirportUsage(s)

const offers = () => slotOffers(s, 'ANF')
const [a, b] = offers()
assert.equal(offers().length, 2)
assert.equal(a.price, 2.5e6)
const cash = s.airline.cash, sellerCash = s.competitors[0].cash
s.airline.cash = 0
assert(buySlotPair(s, a))
assert.equal(d.reserved, 0)
assert.equal(s.competitors[0].routes[0].freq, 2)
s.airline.cash = cash
assert.equal(buySlotPair(s, a), null)
assert.equal(s.airline.cash, cash - a.price)
assert.equal(s.competitors[0].cash, sellerCash + a.price)
assert.equal(s.competitors[0].routes[0].freq, 1)
assert.equal(s.competitors[1].routes[0].freq, 3)
assert.equal(airportSlots(s, 'ANF').free, 2)
assert.equal(d.capacity, 10)
assert(buySlotPair(s, a), 'não repete a compra')
assert(buySlotPair(s, b), 'revalida a cotação')
assert.equal(buySlotPair(s, offers().find(o => o.companyId === 'b')!), null)
assert.equal(buySlotPair(s, offers().find(o => o.companyId === 'a')!), null)
assert.equal(offers().some(o => o.companyId === 'a'), false)
assert.equal(d.reserved, 6)
assert.equal(openRoute(s, 'GRU', 'ANF'), null)
assert.equal(d.entryTransfer, undefined)
const saved = importSaveFile(exportSaveFile(s))!
assert.deepEqual(saved.airportDevelopment!.ANF.slotSales, d.slotSales)
assert.equal(airportSlots(saved, 'ANF').free, 6)
s.competitors[1].routes[0].freq = 1
invalidateAirportUsage(s)
assert.equal(airportSlots(s, 'ANF').free, 8, 'sobra continua disponível sem compra')
assert.equal(d.reserved, 6)
assert.equal(slotOffers(s, 'XXX').length, 0)
assert.equal(slotOffers(s, 'RAI').length, 0, 'sobra pública não gera oferta')
for (const [load, price] of [[600, 375_000], [800, 750_000], [950, 1_250_000], [1000, 2_500_000]]) {
  d.slotLoad = [load]
  assert.equal(offers()[0].price, price)
}
d.slotLoad = Array<number>(28).fill(600)
s.day++
recordAirportDay(s, {}, false)
assert.equal(d.slotLoad.length, 28)
assert.equal(offers()[0].price, 388_000, 'um dia a 80% entra na média dos últimos 28 dias')
const works = structuredClone(s)
const terminal = works.airportDevelopment!.ANF
terminal.capacity = 20
terminal.work = {kind:'slots', start:s.day, end:s.day + 365, contribution:0, automatic:true}
const beforeWorks = airportSlots(works, 'ANF')
assert.equal(buySlotPair(works, slotOffers(works, 'ANF')[0]), null)
assert.equal(airportSlots(works, 'ANF').reserved, beforeWorks.reserved + 1)
delete terminal.work
assert.equal(airportSlots(works, 'ANF').reserved, d.reserved + 2)

// A entrada automática antiga reteve 4 rotações para a rival que programou 5.
s.competitors = [{...first, id: 'a', routes: [route('SCL', 5)]}]
Object.assign(d, {capacity: 10, reserved: 2, entryAccess: true, entryTransfer: {companyId:'a', allowance:8, source:'operation'}})
delete d.slotSales
invalidateAirportUsage(s)
const receipt = structuredClone(d.entryTransfer)
assert.equal(rivalFrequency(s, s.competitors[0].routes[0]), 4)
assert.equal(buySlotPair(s, offers()[0]), null)
assert.equal(rivalFrequency(s, s.competitors[0].routes[0]), 3)
assert.deepEqual(d.entryTransfer, receipt)
assert.equal(airportSlots(s, 'ANF').free, 4)

// Um par programado pode estar ocioso na origem por falta de espaço no destino.
s.airportDevelopment!.SCL.capacity = 2
invalidateAirportUsage(s)
const idle = offers()[0]
assert.equal(idle.source, 'idle')
assert.equal(buySlotPair(s, idle), null)
assert.equal(rivalFrequency(s, s.competitors[0].routes[0]), 1)
// Uma rival com frequências na fila também pode vender um par que de fato opera.
delete d.entryTransfer
delete d.slotSales
Object.assign(d, {capacity: 10, reserved: 0})
s.airportDevelopment!.SCL.capacity = 100
s.competitors = [{...first, id: 'a', routes: [route('SCL', 8)]}]
invalidateAirportUsage(s)
assert.equal(rivalFrequency(s, s.competitors[0].routes[0]), 5)
assert.equal(offers()[0].source, 'operation')
assert.equal(buySlotPair(s, offers()[0]), null)
assert.equal(s.competitors[0].routes[0].freq, 7, 'cede só uma frequência da programação')
assert.equal(rivalFrequency(s, s.competitors[0].routes[0]), 4)
assert.equal(airportSlots(s, 'ANF').free, 2)
s.day++
invalidateAirportUsage(s)
assert.equal(rivalFrequency(s, s.competitors[0].routes[0]), 4)
console.log('OK: negociação por operadora, caixa, escassez, compra repetida, cessão inicial, capacidade livre e save.')
