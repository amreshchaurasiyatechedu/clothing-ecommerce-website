import { ArrowUpRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { products } from '../data/products.js'

const completeLooks = [
  { title: 'Shirt + Jeans', ids: ['daily-cotton-shirt', 'straight-denim'] },
  { title: 'T-Shirt + Cargo', ids: ['everyday-tee', 'monsoon-cargo-pants'] },
  { title: 'Kurta Pajama + Nehru Jacket', ids: ['kurta-pajama-set', 'nehru-jacket'] },
  { title: 'Formal Shirt + Trousers', ids: ['office-formal-shirt', 'formal-trousers'] },
  { title: 'Hoodie + Joggers', ids: ['oversized-hoodie', 'gym-joggers'] },
  { title: 'Polo + Chinos', ids: ['polo-tee', 'everyday-chino'] },
]

export function CompleteTheLook({ productId }) {
  const looks = completeLooks.filter((look) => !productId || look.ids.includes(productId))
  if (!looks.length) return null
  return <section className="section-block complete-look-section"><div className="section-heading"><div><span className="eyebrow">Considered combinations</span><h2>Complete the look.</h2></div></div><div className="complete-look-grid">{looks.map((look) => {
    const pieces = look.ids.map((id) => products.find((product) => product.id === id)).filter(Boolean)
    return <article className="complete-look-pair" key={look.title}><h3>{look.title}</h3><div className="complete-look-pieces">{pieces.map((product, index) => <span className="complete-look-piece-wrap" key={product.id}>{index > 0 && <Plus className="complete-look-plus" size={16} aria-hidden="true" />}<Link to={`/products/${product.id}`} className="complete-look-piece"><img src={product.image} alt="" loading="lazy" /><span>{product.name}</span><ArrowUpRight size={14} aria-hidden="true" /></Link></span>)}</div></article>
  })}</div></section>
}
