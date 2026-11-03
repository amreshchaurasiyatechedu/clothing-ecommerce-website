import { RefreshCw } from 'lucide-react'

export function CatalogStatus({ loading, error, empty = false, onRetry }) {
  if (loading) {
    return <section className="empty-state page-shell" role="status"><span className="eyebrow">Store catalogue</span><h2>Loading the collection.</h2><p>Checking current products and availability.</p></section>
  }
  if (error) {
    return <section className="empty-state page-shell" role="alert"><span className="eyebrow">Catalogue unavailable</span><h2>We could not load the current products.</h2><p>{error}</p><button className="button button-dark" type="button" onClick={onRetry}>Try again <RefreshCw size={15} /></button></section>
  }
  if (empty) {
    return <section className="empty-state page-shell" role="status"><span className="eyebrow">Store catalogue</span><h2>No products are available yet.</h2><p>The catalogue is connected, but it does not contain any published products. Please check back soon.</p><button className="button button-dark" type="button" onClick={onRetry}>Check again <RefreshCw size={15} /></button></section>
  }
  return null
}
