import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { browserPath } from './browser.mjs'

const browser = await chromium.launch({executablePath: browserPath})
try {
  const page = await browser.newPage({viewport: {width: 390, height: 900}})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(process.env.URL ?? 'http://127.0.0.1:5173/')
  await page.evaluate(async () => {
    const {newGame} = await import('/src/game/engine.ts')
    const {saveGame} = await import('/src/game/save.ts')
    const s = newGame({name: 'Negociação', code: 'NG', hub: 'GRU', seed: 17, densidade: 'enxuta'})
    s.airline.cash = 1e8
    s.paused = true
    s.competitors = [{...s.competitors[0], name: 'Operadora local', routes: [
      {key:'ANF>SCL', from:'ANF', to:'SCL', freq:4, seats:140, fare:1, quality:1},
    ]}]
    Object.assign(s.airportDevelopment.ANF, {capacity:8, reserved:0, entryAccess:true})
    saveGame(s, 1)
  })
  await page.reload()
  await page.getByRole('button', {name:'Continuar', exact:true}).first().click()
  const nav = page.getByRole('navigation')
  await nav.getByRole('button', {name:'Mercado'}).click()
  await page.getByRole('button', {name:'Aeronaves', exact:true, pressed:true}).waitFor()
  await nav.getByRole('button', {name:/^Rotas/}).click()
  await page.getByRole('button', {name:'Abrir rota', exact:true}).click()
  await page.getByPlaceholder('cidade, país ou código').fill('ANF')
  await page.getByRole('row', {name:/ANF/}).first().click()
  await page.getByRole('button', {name:'Negociar slots em ANF'}).click()
  await page.getByRole('heading', {name:/ANF ·/}).waitFor()
  await page.getByText('0 slots livres para sua malha no dia de pico').waitFor()
  await page.getByRole('button', {name:/Comprar par de Operadora local/}).click()
  await page.getByRole('button', {name:'Confirmar compra'}).click()
  await page.getByText('2 slots livres para sua malha no dia de pico').waitFor()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await nav.getByRole('button', {name:/^Rotas/}).click()
  assert(await page.getByRole('button', {name:/Abrir por/}).isEnabled())
  await page.getByRole('button', {name:'Fechar', exact:true}).click()
  await nav.getByRole('button', {name:'Mercado'}).click()
  await page.getByRole('searchbox', {name:'Buscar aeroporto por sigla ou cidade'}).fill('Lisboa')
  await page.getByRole('button', {name:/LIS.*Lisboa/i}).first().click()
  await page.getByText('Sem oferta no momento.').waitFor()
  await page.getByRole('button', {name:'Aeronaves', exact:true}).click()
  await page.getByRole('searchbox', {name:'Buscar aeronave'}).waitFor()
  assert.deepEqual(errors, [])
  console.log('OK: bloqueio em Rotas, compra no Mercado, retorno à rota e busca por cidade no celular.')
} finally {
  await browser.close()
}
