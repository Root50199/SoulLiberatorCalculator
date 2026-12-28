import type { Catalog } from './model.ts'

export interface Snapshot {
  owners: { id: string; name: string; kind: string; complete: boolean }[]
  stacks: { entity: string; owner: string; id: number; quantity: number; pocket: string; bound: boolean }[]
}
export interface Batch { owner: string; key: string; count: number }
type Stock = Record<number, number>
const obol = 5300217
// Bound variants in the bundled item catalog, including non-shop drops.
function bound(id: number) {
  return id === obol || (id >= 5100334 && id <= 5100361) || id === 5100425
}

export function intermediateRecipes(catalog: Catalog) {
  return catalog.recipes.filter(r => !catalog.slIds.includes(r.productId) && !bound(r.productId) &&
    r.output > 0 && r.section !== 'MetalExtraction' &&
    r.ingredients.every(i => i.matchStatus === 'wildcard_category_candidate' && i.quantity > 0) &&
    r.ingredients.some(i => i.candidates.some(bound)) &&
    catalog.sources.some(s => s.key === 'craft:' + r.key && s.kind === 'craft'))
}

export function project(catalog: Catalog, data: Snapshot, main: string, batches: Batch[]) {
  const owners = new Map(data.owners.map(o => [o.id, o]))
  const wallets = new Map<string, Stock>()
  const locations = new Map<number, string[]>()
  const seen = new Set<string>()
  let pool: Stock = {}
  for (const o of data.owners) if (o.kind === 'character') wallets.set(o.id, {})
  for (const s of data.stacks) {
    const owner = owners.get(s.owner)
    if (!owner || !s.entity || seen.has(s.entity) || !Number.isSafeInteger(s.quantity) || s.quantity <= 0) continue
    seen.add(s.entity)
    const restricted = s.bound || bound(s.id)
    const stock = restricted ? wallets.get(s.owner) : pool
    if (stock) stock[s.id] = (stock[s.id] ?? 0) + s.quantity
    const label = [owner.name, owner.kind, s.pocket, '×' + s.quantity,
      restricted ? 'bound' : '', owner.complete ? '' : 'partial'].filter(Boolean).join(' · ')
    locations.set(s.id, [...locations.get(s.id) ?? [], label])
  }

  const recipes = intermediateRecipes(catalog)
  const name = (id: number) => catalog.items.find(i => i.id === id)?.name ?? String(id)
  const steps = batches.map(batch => {
    const recipe = recipes.find(r => r.key === batch.key)
    const wallet = { ...wallets.get(batch.owner) }
    const shared = { ...pool }
    const notes: string[] = []
    if (!recipe || !wallets.has(batch.owner) || !Number.isSafeInteger(batch.count) ||
        batch.count < 1 || batch.count > 9999) return 'Skipped — invalid batch'
    for (const ingredient of recipe.ingredients) {
      let need = ingredient.quantity * batch.count
      for (const stock of [wallet, shared]) {
        for (const id of ingredient.candidates) {
          const used = Math.min(stock[id] ?? 0, need)
          if (!used) continue
          stock[id] -= used
          need -= used
          notes.push((stock === wallet ? 'Bound ' : 'Shared ') + name(id) + ' ×' + used)
        }
      }
      if (!need) continue
      const offer = catalog.sources.find(s => ingredient.candidates.includes(s.itemId) &&
        s.kind === 'shop' && (s.origin === 'manual' || s.name === 'Leannan') &&
        s.currency === 'item' && s.currencyItemId === obol && s.quantity === 1 && s.price && s.price > 0 &&
        bound(s.itemId) && (batch.owner === main || ![5100334, 5100335].includes(s.itemId)))
      if (!offer?.price) return 'Skipped — missing ' + name(ingredient.candidates[0]) + ' ×' + need
      const cost = need * offer.price
      if ((wallet[obol] ?? 0) < cost) return 'Skipped — short ' + (cost - (wallet[obol] ?? 0)) + ' Obols'
      wallet[obol] -= cost
      notes.push('Buy ' + name(offer.itemId) + ' ×' + need + ' for ' + cost + ' Obols')
    }
    shared[recipe.productId] = (shared[recipe.productId] ?? 0) + recipe.output * batch.count
    wallets.set(batch.owner, wallet)
    pool = shared
    return notes.join(' · ')
  })
  const inventory = { ...pool }
  for (const [id, qty] of Object.entries(wallets.get(main) ?? {})) {
    inventory[+id] = (inventory[+id] ?? 0) + qty
  }
  return { inventory, locations, steps, wallets }
}
