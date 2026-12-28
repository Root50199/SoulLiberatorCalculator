import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PlannerStore } from '../electron/planner-store.mjs'
import { intermediateRecipes, project, type Snapshot } from '../src/airgetlam.ts'

test('shared stock, private wallets and Pure Strength Crystal with mixed Raw Force', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sl-air-'))
  const path = join(dir, 'catalog.sqlite')
  copyFileSync('data/soul-liberator.sqlite', path)
  const store = new PlannerStore(path)
  t.after(() => { store.close(); rmSync(dir, { recursive: true }) })
  const catalog = store.catalog()
  const recipes = intermediateRecipes(catalog)
  assert.ok(recipes.every(r => !catalog.slIds.includes(r.productId)))
  const crystal = recipes.find(r => r.productId === 5100284)!
  assert.ok(crystal)
  const data: Snapshot = {
    owners: ['main', 'alt', 'bank', 'pet'].map(id => ({ id, name: id, complete: true,
      kind: ['bank','pet'].includes(id) ? id : 'character' })),
    stacks: [],
  }
  function add(owner: string, id: number, quantity: number) {
    data.stacks.push({ entity: String(data.stacks.length + 1), owner, id, quantity, pocket: 'Bag', bound: false })
  }
  add('main', 5300217, 99)
  add('alt', 5300217, 75)
  add('alt', 5100334, 3)
  add('alt', 5100335, 2)
  add('bank', 64674, 3)
  add('pet', 64674, 2)
  data.stacks.push(data.stacks.at(-1)!)
  for (const i of crystal.ingredients) if (!i.candidates.includes(64674)) add('main', i.candidates[0], i.quantity)
  const initial = project(catalog, data, 'main', [])
  assert.equal(initial.inventory[64674], 5)
  assert.equal(initial.locations.get(64674)?.length, 2)
  assert.equal(initial.inventory[5100334], undefined)
  assert.equal(initial.inventory[5100335], undefined)
  assert.equal(project(catalog, data, 'alt', []).inventory[5100334], 3)
  const batch = { owner: 'alt', key: crystal.key, count: 1 }
  const result = project(catalog, data, 'main', [batch, batch])
  assert.equal(result.inventory[5100284], crystal.output, result.steps.join(' '))
  assert.equal(result.inventory[64674], 0)
  assert.equal(result.inventory[5300217], 99)
  assert.equal(result.wallets.get('alt')![5300217], 0)
  assert.match(result.steps[1], /Skipped/)
  add('alt', 5100425, 15)
  const held = project(catalog, data, 'main', [batch])
  assert.equal(held.wallets.get('alt')![5300217], 75)
  assert.equal(held.inventory[5100284], crystal.output)
  assert.deepEqual(project(catalog, data, 'main', [{ ...batch, count: 2 }]).inventory, initial.inventory)
})
