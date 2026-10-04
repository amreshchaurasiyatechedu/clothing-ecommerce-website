import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductCard } from './ProductCard.jsx'

export function RecommendationShelf({ eyebrow, title, items, link = '/shop' }) {
  if (!items.length) return null
  return <section className="section-block product-section merch-section recommendation-section"><div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><Link to={link} className="text-link">Shop the edit <ArrowUpRight size={16} /></Link></div><div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} rating={product.rating ?? 0} reviewCount={product.reviewCount ?? product.reviews?.length ?? 0} />)}</div></section>
}
