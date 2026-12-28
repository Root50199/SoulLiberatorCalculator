import { useMemo, useState } from 'react'
import type { Catalog } from './model'
import { intermediateRecipes, project, type Snapshot, type Batch } from './airgetlam'

export function useAirInventory(catalog: Catalog | null) {
  const [address, setAddress] = useState('http://127.0.0.1:18317')
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [main, setMain] = useState('')
  const [alt, setAlt] = useState('')
  const [key, setKey] = useState('')
  const [count, setCount] = useState('1')
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [stamp, setStamp] = useState('')
  const [search, setSearch] = useState('')
  const synced = useMemo(() => catalog && snapshot ? project(catalog, snapshot, main, batches) : null,
    [catalog, snapshot, main, batches])
  const characters = snapshot?.owners.filter(o => o.kind === 'character')
    .sort((a, b) => Number(b.complete) - Number(a.complete) || a.name.localeCompare(b.name)) ?? []
  const recipes = catalog ? intermediateRecipes(catalog) : []
  const name = (id: number) => catalog?.items.find(i => i.id === id)?.name ?? String(id)
  const character = (id: string) => characters.find(c => c.id === id)?.name
  const options = characters.map(c => <option key={c.id} value={c.id}>{c.name} · {synced?.wallets.get(c.id)?.[5300217] ?? 0} Obols{!c.complete && ' · partial'}</option>)
  async function refresh() {
    setLoading(true)
    setMessage('')
    try {
      const data = await window.soulLiberator!.inventory(address.trim())
      if (!data.owners.some(o => o.kind === 'character')) throw new Error('No characters recorded yet.')
      const saved = localStorage.getItem('crafter:' + address)
      setMain(data.owners.some(o => o.kind === 'character' && o.id === saved) ? saved! : '')
      setSnapshot(data)
      setBatches([])
      setAlt('')
      setStamp(new Date().toLocaleTimeString())
    } catch (err) {
      setMessage((snapshot ? 'Keeping previous snapshot. ' : '') + String(err))
    } finally { setLoading(false) }
  }
  const location = (ids: number[]) => synced ? ids.flatMap(id => synced.locations.get(id) ?? []).join('\n') || 'None recorded' : undefined
  const panel = <details className="air-inventory">
    <summary>Airgetlam · {snapshot ? (character(main) || 'Choose crafter') + ' · ' + stamp + (batches.length ? ' · projected' : '') : 'Manual inventory'}</summary>
    <div>
      <input aria-label="Viewer URL" value={address} disabled={loading || !!snapshot} onChange={e => setAddress(e.target.value)} />
      <button disabled={loading} onClick={refresh}>{loading ? 'Reading…' : snapshot ? 'Refresh' : 'Load inventory'}</button>
      {snapshot && <button disabled={loading} onClick={() => { setSnapshot(undefined); setBatches([]); setMessage('') }}>Use manual</button>}
    </div>
    {message && <p role="alert">{message}</p>}
    {synced && <>
      <label>Main / crafter <select disabled={loading} value={main} onChange={e => {
        setMain(e.target.value)
        setBatches([])
        localStorage.setItem('crafter:' + address, e.target.value)
      }}><option value="">Shared items only</option>{options}</select></label>
      <p>Last known stock. Partial inventories may be incomplete. Only the main can buy Cores and Essence with Obols.</p>
      <details><summary>Item locations · before crafts</summary>
        <input placeholder="Filter by item or owner" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="air-list">{Array.from(synced.locations, ([id, lines]) => {
          const matches = lines.filter(line => (name(id) + ' ' + line).toLowerCase().includes(search.toLowerCase()))
          return matches.length ? <p key={id}><strong>{name(id)}</strong><br/>{matches.join('\n')}</p> : null
        })}</div>
      </details>
      {main && <details><summary>Plan shared crafts ({batches.length})</summary>
        <p>Uses the maker’s bound stock, then shared stock, then their Obols. Only the product is shared. Refresh or changing main clears projections.</p>
        <div><select aria-label="Maker" value={alt} onChange={e => setAlt(e.target.value)}><option value="">Choose maker</option>{options}</select>
          <select aria-label="Product" value={key} onChange={e => setKey(e.target.value)}><option value="">Choose product</option>
            {recipes.map(r => <option key={r.key} value={r.key}>{name(r.productId)} ×{r.output} · {r.section}</option>)}</select>
          <input aria-label="Batches" type="number" min="1" max="9999" value={count} onChange={e => setCount(e.target.value)} />
          <button disabled={loading || !alt || !key || !Number.isInteger(+count) || +count < 1 || +count > 9999}
            onClick={() => setBatches([...batches, { owner: alt, key, count: +count }])}>Plan</button></div>
        {batches.map((b, i) => <p key={i}><button onClick={() => setBatches(batches.filter((_, j) => j !== i))}>Remove</button>
          {' '}{character(b.owner)} · {name(recipes.find(r => r.key === b.key)!.productId)} · {b.count} batches<br/>{synced.steps[i]}</p>)}
      </details>}
    </>}
  </details>
  return { synced, panel, location }
}
