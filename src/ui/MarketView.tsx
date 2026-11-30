import { SlotMarket } from './SlotMarket'
import { Activity, useMemo, useState } from 'react'
import { AIRCRAFT_ALL, acLabel, ehCargueiro, FAMILY_OF, type AircraftType } from '../game/data/aircraft'
import { AIRPORT_BY_IATA } from '../game/data/airports'
import { engineLabel, type Engine } from '../game/data/engines'
import {
  cabinComfort, cabinLength, defaultCabin, normalizarCabine, rowLayout, sumSeats, textoDasClasses,
} from '../game/cabin'
import { cabinesDoModelo, chaveCabine } from '../game/cabinProfiles'
import { custoDeFabrica } from '../game/seatModels'
import { SeatMapEditor } from './SeatMapEditor'
import { useCabine } from './useCabine'
import { leaseMonthly, marketPrice } from '../game/economy'
import {
  buyAircraft, km, metros, money, num, PRAZO_DO_ARRENDAMENTO,
} from '../game/engine'
import { enginesOf, withEngine } from '../game/spec'
import { useGame } from '../store/useGame'
import { AircraftArt } from '../livery/AircraftArt'
import { Card } from './components/Bits'
import { type Cabins, type SeatConfig } from '../game/types'

const FAMILY_LABEL: Record<string, string> = {
  turboprop: 'Turboélice', regional: 'Regional', narrowbody: 'Corredor único', widebody: 'Fuselagem larga',
  freighter: 'Cargueiro',
}

export function MarketView({slotAirport, onSelect}: {slotAirport: string | null; onSelect: (iata: string | null) => void}) {
  const {state} = useGame()
  return <div className="grid">
    <div className="row tight" role="group" aria-label="Mercado">
      <button className={`btn sm ${slotAirport ? '' : 'primary'}`} aria-pressed={!slotAirport} onClick={() => onSelect(null)}>Aeronaves</button>
      <button className={`btn sm ${slotAirport ? 'primary' : ''}`} aria-pressed={!!slotAirport} onClick={() => onSelect(slotAirport ?? state.airline.hubs[0])}>Slots</button>
    </div>
    <Activity mode={slotAirport ? 'hidden' : 'visible'}><AircraftMarket /></Activity>
    {slotAirport && <SlotMarket key={slotAirport} airport={slotAirport} onSelect={onSelect} />}
  </div>
}

function AircraftMarket() {
  const { state, act, toast } = useGame()
  const [selId, setSelId] = useState('a320neo')
  const [fam, setFam] = useState('todos')
  const [query, setQuery] = useState('')
  const [engineId, setEngineId] = useState<string | null>(null)
  const year = state.startYear + state.day / 365

  const model = AIRCRAFT_ALL.find((a) => a.id === selId) ?? AIRCRAFT_ALL[0]
  const options = enginesOf(model)
  const chosen = options.find((e) => e.id === engineId) ?? options[0]
  const sel = withEngine(model, chosen?.id)

  const list = useMemo(() => {
    const term = query.toLowerCase().replace(/[^a-z0-9]/g, '')
    return AIRCRAFT_ALL.filter(a => (fam === 'todos' || a.family === fam) &&
      `${acLabel(a)} ${a.id} ${FAMILY_OF[a.id]}`.toLowerCase().replace(/[^a-z0-9]/g, '').includes(term))
  }, [fam, query])

  function pick(t: AircraftType) {
    setSelId(t.id)
    setEngineId(null)
  }

  const price = marketPrice(sel)
  const lease = leaseMonthly(sel)
  const available = year >= sel.since

  return (
    <div className="split">
      <Card
        title="Catálogo"
        right={
          <div className="row tight">
            {['todos', 'turboprop', 'regional', 'narrowbody', 'widebody', 'freighter'].map((f) => (
              <button key={f} className={`btn sm ${fam === f ? 'primary' : ''}`} onClick={() => setFam(f)}>
                {f === 'todos' ? 'Todos' : FAMILY_LABEL[f]}
              </button>
            ))}
          </div>
        }
      >
        <label className="row" style={{ marginBottom: 12 }}>Buscar aeronave
          <input aria-label="Buscar aeronave" type="search" placeholder="Nome, fabricante ou modelo" value={query} onChange={e => setQuery(e.target.value)} />
          <span className="muted">{list.length} {list.length === 1 ? 'modelo' : 'modelos'}</span>
        </label>
        <div className="scroll alta">
          <table>
            <thead>
              <tr>
                <th>Modelo</th><th>Família</th><th className="r">Máx. / carga</th><th className="r">Fileira</th>
                <th className="r">Alcance</th><th className="r">Pista</th><th className="r">Consumo</th><th className="r">Preço</th>
              </tr>
            </thead>
            <tbody>
              {!list.length && <tr><td colSpan={8} className="dim">Nenhuma aeronave corresponde à busca nesta categoria.</td></tr>}
              {list.map((a) => {
                const ok = year >= a.since
                return (
                  <tr key={a.id} className={`click ${model.id === a.id ? 'on' : ''}`} onClick={() => pick(a)}>
                    <td>
                      <b>{acLabel(a)}</b>
                      {!ok && <span className="chip bad" style={{ marginLeft: 6 }}>{a.since}</span>}
                    </td>
                    <td className="muted">{FAMILY_OF[a.id] ?? ''}</td>
                    {/* Cargueiro não tem assento nem fileira: o que o define é a carga paga. */}
                    <td className="r">{ehCargueiro(a) ? `${a.payload} t` : a.maxSeats}</td>
                    <td className="r">{ehCargueiro(a) ? '—' : rowLayout(a, 'y')}</td>
                    <td className="r">{km(a.range)}</td>
                    <td className="r">{metros(a.runwayMin)}</td>
                    <td className="r">{num(a.burn)} kg/h</td>
                    <td className="r">{money(marketPrice(a))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid" style={{ gap: 14 }}>
        <Card
          title={acLabel(model)}
          right={<span className="chip grey">{FAMILY_OF[model.id] ?? FAMILY_LABEL[model.family]}</span>}
        >
          <div className="plane-frame" style={{ marginBottom: 12 }}>
            <AircraftArt
              type={sel} engineId={chosen?.id} livery={state.airline.livery}
              titles={state.airline.name} registration={state.airline.code}
              flagCC={AIRPORT_BY_IATA[state.airline.hubs[0]]?.cc}
            />
          </div>
          <div className="grid g2" style={{ gap: 8, fontSize: 13 }}>
            <div><span className="muted">Alcance</span><br />{km(sel.range)}</div>
            <div><span className="muted">Velocidade</span><br />{num(sel.speed)} kt</div>
            <div><span className="muted">Pista mín.</span><br />{metros(sel.runwayMin)}</div>
            <div><span className="muted">Consumo</span><br />{num(sel.burn)} kg/h</div>
            {/* Um cargueiro não tem cabine: mostrar assento e fileira nele seria
                inventar número. O que descreve a peça é a carga paga. */}
            {ehCargueiro(model) ? (
              <>
                <div><span className="muted">Carga paga</span><br />{model.payload} t</div>
                <div><span className="muted">Cabine</span><br />sem cabine</div>
              </>
            ) : (
              <>
                <div><span className="muted">Limite de saídas</span><br />{model.maxSeats} passageiros</div>
                <div><span className="muted">Econômica</span><br />{rowLayout(model, 'y')}</div>
                <div><span className="muted">Executiva</span><br />{rowLayout(model, 'c')}</div>
                <div><span className="muted">Cabine útil</span><br />{(cabinLength(model) / 39.37).toFixed(1)} m</div>
              </>
            )}
          </div>
        </Card>

        {options.length > 0 && (
          <Card
            title="Motorização"
            right={
              <span className="muted" style={{ fontSize: 12 }}>
                {options.length === 1 ? 'motor único' : `${options.length} opções de fábrica`}
              </span>
            }
          >
            <div className="grid" style={{ gap: 8 }}>
              {options.map((e) => (
                <EngineOption key={e.id} engine={e} prop={model.shape.prop} on={chosen?.id === e.id} year={year} onPick={() => setEngineId(e.id)} />
              ))}
            </div>
          </Card>
        )}

        <Encomenda
          key={`${model.id}-${chosen?.id ?? ''}`}
          model={model} price={price} lease={lease} available={available} since={sel.since}
          onAcquire={(arrendar, cabine) => {
            const err = act((s) => buyAircraft(s, model.id, arrendar, { engineId: chosen?.id, cabine }))
            if (err) toast(err, 'error')
          }}
        />
      </div>
    </div>
  )
}


/**
 * Cabine de fábrica e aquisição, no mesmo componente porque são a mesma
 * decisão: o preço que aparece no botão depende do interior escolhido acima.
 *
 * O editor é o **mesmo** da tela da frota — foto da poltrona, distribuição da
 * fileira e mapa dos assentos. Quem compra um avião quer ver o que está
 * comprando, e duas telas de cabine com aparências diferentes seriam duas
 * telas para manter.
 */
function Encomenda({ model, price, lease, available, since, onAcquire }: {
  model: AircraftType; price: number; lease: number; available: boolean; since: number
  onAcquire: (lease: boolean, cabine?: { seats: Cabins; pitch: Cabins; seatConfig?: SeatConfig }) => void
}) {
  const { state } = useGame()
  const serie = useMemo(() => {
    const base = defaultCabin(model, 1)
    return normalizarCabine(model, base.seats, base.pitch)
  }, [model])
  const cab = useCabine(model, serie)
  const salvas = cabinesDoModelo(state, model.id)
  const carga = ehCargueiro(model)

  const encomenda = { seats: cab.seats, pitch: cab.pitch, seatConfig: cab.seatConfig }
  const chave = chaveCabine(encomenda)
  const chaveSerie = chaveCabine(serie)
  const salva = salvas.find(c => chaveCabine(c) === chave)
  const temSerie = salvas.some(c => chaveCabine(c) === chaveSerie)
  const personalizada = chave !== chaveSerie && !carga
  // Só cobra interior de quem encomendou: a cabine de série já vem no preço.
  const extra = personalizada ? custoDeFabrica(cab.seats, cab.seatConfig) : 0
  const conforto = cabinComfort(model, cab.seats, cab.pitch, cab.seatConfig)
  // O arrendador não cobra o interior à vista: ele dilui no contrato. Ver
  // `buyAircraft`, que é quem manda — aqui só se repete a conta para a tela.
  const mensal = lease + extra / PRAZO_DO_ARRENDAMENTO
  const comprar = (arrendar: boolean) => onAcquire(arrendar, personalizada ? encomenda : undefined)

  return (
    <>
      {!carga && (
        <Card
          title="Cabine de fábrica"
          right={
            <span className="muted" style={{ fontSize: 12 }}>
              {sumSeats(cab.seats)} de {model.maxSeats}
            </span>
          }
        >
          {/*
            Escolher aqui sai mais barato do que escolher depois: as poltronas
            custam o mesmo, mas a reforma — 240 mil e dois a quatro dias de
            avião parado — só existe para quem recebe o interior de série e
            troca em seguida.
          */}
          {salvas.length > 0 && (
            <label className="field">
              <span>Configuração de cabine salva</span>
              <select aria-label="Configuração de cabine salva" value={salva?.id ?? (personalizada ? '' : 'serie')}
                onChange={e => cab.carregar(salvas.find(c => c.id === e.target.value) ?? serie)}>
                <option value="" disabled>Configuração em edição</option>
                {!temSerie && <option value="serie">Cabine de série</option>}
                {salvas.map(c => <option key={c.id} value={c.id}>{c.nome} · {sumSeats(c.seats)} assentos</option>)}
              </select>
            </label>
          )}

          <SeatMapEditor
            type={model} seats={cab.seats} pitch={cab.pitch} config={cab.seatConfig}
            change={(c, p) => cab.aplicar({ seats: cab.seats, pitch: p, config: c })}
            setAssentos={cab.setAssentos} setPasso={cab.setPasso}
          />

          <p className="muted" style={{ fontSize: 12, marginBottom: 0, marginTop: 10 }}>
            Conforto desta cabine: <b>{(conforto * 100).toFixed(0)}</b> — passo e modelo de
            poltrona entram nele, e a média da frota puxa a reputação da companhia mês a mês.
            {' '}
            {personalizada
              ? `Interior encomendado: ${money(extra)}, cobrado junto com a aeronave. O avião entra voando — quem remonta depois paga a reforma e fica com a cauda parada.`
              : 'A cabine mostrada acompanha a aeronave; altere as poltronas para encomendar outra configuração.'}
            {' '}{textoDasClasses(model)}
          </p>
        </Card>
      )}

      <Card title="Aquisição">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="dim">Compra à vista</span><b className="num">{money(price + extra)}</b>
        </div>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <span className="dim">Arrendamento</span>
          <b className="num">{money(mensal)}/mês{' '}
            <span className="muted" style={{ fontWeight: 400 }}>
              + 2 meses de caução
              {extra > 0 ? ` · o interior entra na mensalidade, em ${PRAZO_DO_ARRENDAMENTO} meses` : ''}
            </span>
          </b>
        </div>
        <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>
          {carga
            ? `Leva até ${model.payload} t de carga paga e só voa em rota de carga.`
            : `Entra com ${sumSeats(cab.seats)} assentos${cab.seats.c > 0 ? `, ${cab.seats.c} na executiva` : ''}. Para reformar depois, abra Manutenção → Reconfiguração.`}
        </p>
        <div className="row">
          <button className="btn primary" disabled={!available || state.airline.cash < price + extra}
            onClick={() => comprar(false)}>
            Comprar
          </button>
          <button className="btn" disabled={!available || state.airline.cash < mensal * 2}
            onClick={() => comprar(true)}>
            Arrendar
          </button>
        </div>
        {!available && (
          <p className="bad" style={{ fontSize: 12, marginBottom: 0 }}>Disponível a partir de {since}.</p>
        )}
      </Card>
    </>
  )
}

function EngineOption({
  engine, prop, on, year, onPick,
}: { engine: Engine; prop: boolean; on: boolean; year: number; onPick: () => void }) {
  const later = year < engine.since
  const d = (v: number, higherIsBetter = false) => {
    const p = (v - 1) * 100
    if (Math.abs(p) < 0.4) return <span className="muted">igual</span>
    const good = higherIsBetter ? p > 0 : p < 0
    return <b className={good ? 'good' : 'bad'}>{p > 0 ? '+' : ''}{p.toFixed(1)}%</b>
  }
  return (
    <button type="button" className={`opt ${on ? 'on' : ''}`} disabled={later} onClick={onPick}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b>{engineLabel(engine)}</b>
        {later ? (
          <span className="chip bad">a partir de {engine.since}</span>
        ) : (
          <span className="muted" style={{ fontSize: 12 }}>
            {num(engine.thrust)} {prop ? 'shp · hélice' : 'lbf · fan'} {engine.fan.toFixed(2)} m
          </span>
        )}
      </div>
      <div className="row tight" style={{ gap: 12, fontSize: 12, margin: '5px 0' }}>
        <span className="muted">consumo {d(engine.burn)}</span>
        <span className="muted">oficina {d(engine.maint)}</span>
        <span className="muted">alcance {d(engine.range, true)}</span>
        <span className="muted">ruído {d(engine.noise)}</span>
        {engine.price !== 0 && (
          <span className="muted">preço {engine.price > 0 ? '+' : ''}{engine.price} M</span>
        )}
      </div>
      <small className="dim">{engine.note}</small>
    </button>
  )
}
