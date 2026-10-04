import { useEffect, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CompleteTheLook } from '../components/CompleteTheLook.jsx'
import { ProductCard } from '../components/ProductCard.jsx'
import { RecommendationShelf } from '../components/RecommendationShelf.jsx'
import { mapRecommendationProducts } from '../components/recommendationProducts.js'
import { useStore } from '../context/useStore.js'
import { collections, comboOffers, discountCollections, formatPrice, products, publicAssetPath } from '../data/products.js'
import { apiAssetUrl, apiRequest } from '../lib/authApi.js'

const featuredProducts = products.slice(0, 4)
const newArrivals = products.filter((product) => product.isNew)
const bestSellers = products.filter((product) => product.isBestSeller)
const trendingProducts = products.filter((product) => product.isTrending)
const discountProduct = products.find((product) => product.id === 'everyday-chino')
const marqueeProductIds = ['relaxed-oxford', 'everyday-tee', 'straight-denim', 'cotton-kurta', 'field-jacket', 'everyday-chino']
const marqueeProducts = marqueeProductIds.map((id) => products.find((product) => product.id === id)).filter(Boolean)

const reviews = [
  { quote: 'The kind of shirt you reach for without thinking. Somehow it works every time.', name: 'Alex M.', item: 'Relaxed Oxford Shirt' },
  { quote: 'Finally, jeans that feel like mine from the first wear. The cut is just right.', name: 'Jordan R.', item: 'Straight Denim Jean' },
  { quote: 'Simple, solid, and even better after a few washes. Already looking at another color.', name: 'Chris L.', item: 'Heavyweight Everyday Tee' },
]

const categoryTiles = [
  { label: 'Shirts & everyday layers', detail: 'Made for warm days', category: 'Shirts', image: publicAssetPath('/clothing-images/clothing-014.jpg') },
  { label: 'Indian wear', detail: 'Weddings, festivals, family days', category: 'Indian Wear', image: publicAssetPath('/clothing-images/clothing-078.jpg') },
  { label: 'Trousers & pants', detail: 'Comfort from commute to evening', category: 'Trousers & Pants', image: publicAssetPath('/clothing-images/clothing-047.jpg') },
]
const campaignImageFallbacks = {
  diwali: publicAssetPath('/clothing-images/clothing-078.jpg'), eid: publicAssetPath('/clothing-images/clothing-088.jpg'),
  holi: publicAssetPath('/clothing-images/clothing-066.jpg'), navratri: publicAssetPath('/clothing-images/clothing-087.jpg'),
  'independence-day': publicAssetPath('/clothing-images/clothing-014.jpg'), 'republic-day': publicAssetPath('/clothing-images/clothing-080.jpg'),
  'wedding-season': publicAssetPath('/clothing-images/clothing-078.jpg'), 'summer-sale': publicAssetPath('/clothing-images/clothing-084.jpg'),
  'monsoon-collection': publicAssetPath('/clothing-images/clothing-055.jpg'), 'winter-collection': publicAssetPath('/clothing-images/clothing-062.jpg'),
  'end-of-season-sale': publicAssetPath('/clothing-images/clothing-049.jpg'), 'new-year-sale': publicAssetPath('/clothing-images/clothing-076.jpg'),
}

export function HomePage() {
  const [campaigns, setCampaigns] = useState([])
  const [feeds, setFeeds] = useState({ trending: [], bestSellers: [], newArrivals: [] })
  const [recentlyViewed] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('common-form-recently-viewed') || '[]')
      return Array.isArray(saved) ? saved : []
    } catch { return [] }
  })
  const { wishlist } = useStore()
  useEffect(() => {
    let active = true
    apiRequest('/campaigns', { auth: false }).then((result) => {
      if (active) setCampaigns(result.data ?? [])
    }).catch(() => {})
    Promise.all(['trending', 'best-sellers', 'new-arrivals'].map((type) => apiRequest(`/products/recommendations?type=${type}`, { auth: false }).then((result) => [type === 'best-sellers' ? 'bestSellers' : type === 'new-arrivals' ? 'newArrivals' : type, mapRecommendationProducts(result.data)]).catch(() => null)))
      .then((results) => {
        if (active) setFeeds((current) => ({ ...current, ...Object.fromEntries(results.filter(Boolean)) }))
      })
    return () => { active = false }
  }, [])
  const recentProducts = recentlyViewed.map((id) => products.find((product) => product.id === id)).filter(Boolean).slice(0, 4)
  const wishProducts = wishlist.map((id) => products.find((product) => product.id === id)).filter(Boolean)
  const preference = wishProducts[0] ?? recentProducts[0]
  const affinity = (product) => Number(product.category === preference?.category) * 4
    + Number(product.fit === preference?.fit) * 2
    + product.occasion.filter((occasion) => preference?.occasion.includes(occasion)).length
  const personalized = products.filter((product) => !wishlist.includes(product.id) && !recentlyViewed.includes(product.id))
    .sort((first, second) => affinity(second) - affinity(first) || Number(second.isBestSeller) - Number(first.isBestSeller)).slice(0, 4)
  const youMayLike = products.filter((product) => product.id !== preference?.id)
    .sort((first, second) => affinity(second) - affinity(first)).slice(0, 4)
  const recTrending = feeds.trending.length ? feeds.trending : trendingProducts
  const recBestSellers = feeds.bestSellers.length ? feeds.bestSellers : bestSellers
  const recNewArrivals = feeds.newArrivals.length ? feeds.newArrivals : newArrivals
  return (
    <>
      <section className="home-hero">
        <div className="hero-copy"><span className="eyebrow"><span className="eyebrow-mark" /> Built for Indian seasons</span><h1>Good clothes.<br /><em>Better days.</em></h1><p>Breathable everyday staples, occasion-ready Indian wear, and layers for changing weather.</p><Link to="/shop" className="button button-dark">Shop the collection <ArrowRight size={17} /></Link><span className="hero-scroll"><ArrowDown size={14} /> Everyday to occasion wear</span><span className="hero-index">01 — 04</span></div>
        <div className="hero-image" role="img" aria-label="Men's clothing from the Common Form collection"><img src={publicAssetPath('/clothing-images/clothing-091.jpg')} alt="Blue printed shirt from the collection" fetchPriority="high" /><div className="hero-caption"><span>01 / THE EVERYDAY UNIFORM</span><span>Made to move with you</span></div><div className="hero-stamp">WORN<br />WELL<span>®</span></div></div>
      </section>
      <section className="ticker" aria-label="Our approach"><div>LESS, BUT BETTER <span>✳</span> MADE FOR THE LONG RUN <span>✳</span> KEEP GOOD COMPANY <span>✳</span> LESS, BUT BETTER <span>✳</span></div></section>
      <section className="trending-styles-section" aria-labelledby="trending-styles-title">
        <div className="trending-styles-heading"><div><span className="eyebrow">A moving edit / Common Form</span><h2 id="trending-styles-title">Trending Styles</h2></div><Link to="/shop" className="text-link">Explore our collection <ArrowUpRight size={16} /></Link></div>
        <div className="trending-marquee-viewport">
          <div className="trending-marquee-track">
            {[0, 1].map((copy) => <div className="trending-marquee-group" key={copy} aria-hidden={copy === 1}>
              {marqueeProducts.map((product) => <Link className="trending-product" key={`${copy}-${product.id}`} to={`/products/${product.id}`} tabIndex={copy === 1 ? -1 : undefined}>
                <span className="trending-product-image"><img src={product.image} alt={copy === 1 ? '' : product.name} loading="lazy" decoding="async" /></span>
                <span className="trending-product-copy"><strong>{product.name}</strong><span>{formatPrice(product.price)}</span></span>
              </Link>)}
            </div>)}
          </div>
        </div>
      </section>
      <section className="section-block category-section"><div className="section-heading"><div><span className="eyebrow">Find your footing</span><h2>Start with the staples.</h2></div><Link to="/shop" className="text-link">All categories <ArrowUpRight size={16} /></Link></div><div className="category-grid">{categoryTiles.map((tile, index) => <Link className={`category-tile category-tile-${index + 1}`} key={tile.category} to={`/shop?category=${encodeURIComponent(tile.category)}`}><img src={tile.image} alt={tile.label} loading="lazy" /><span className="category-number">0{index + 1}</span><div className="category-tile-copy"><span>{tile.detail}</span><strong>{tile.label}</strong></div><span className="category-arrow"><ArrowUpRight size={19} /></span></Link>)}</div></section>
      <section className="section-block collection-section"><div className="section-heading"><div><span className="eyebrow">Dress for the moment</span><h2>Shop by edit.</h2></div><Link to="/shop" className="text-link">Shop everything <ArrowUpRight size={16} /></Link></div><div className="collection-grid">{collections.map((collection) => <Link className="collection-link" key={collection.slug} to={`/shop?collection=${collection.slug}`}><strong>{collection.name}</strong><span>{collection.description}</span><ArrowUpRight size={16} aria-hidden="true" /></Link>)}</div></section>
      <section className="section-block offers-section"><div className="section-heading"><div><span className="eyebrow">Good prices, clear terms</span><h2>Shop the offers.</h2></div><Link to="/shop" className="text-link">All products <ArrowUpRight size={16} /></Link></div><div className="collection-grid">{discountCollections.map((offer) => <Link className="collection-link" key={offer.slug} to={offer.kind === 'combo' ? '/#combo-offers' : `/shop?deal=${offer.slug}`}><strong>{offer.name}</strong><span>{offer.description}</span><ArrowUpRight size={16} aria-hidden="true" /></Link>)}</div></section>
      {campaigns.length > 0 && <section className="section-block campaign-section"><div className="section-heading"><div><span className="eyebrow">On the calendar</span><h2>In season.</h2></div></div><div className="campaign-grid">{campaigns.map((campaign) => <Link className="campaign-tile" key={campaign.slug} to={campaign.href}><img src={apiAssetUrl(campaign.imageUrl) || campaignImageFallbacks[campaign.slug] || '/clothing-images/clothing-014.jpg'} alt="" loading="lazy" /><span className="campaign-tile-copy"><span className="eyebrow">{campaign.eyebrow}</span><strong>{campaign.title}</strong><span>{campaign.description}</span><span className="campaign-tile-link">Explore <ArrowRight size={15} /></span></span></Link>)}</div></section>}
      <ProductShelf eyebrow="The short list" title="Featured pieces." items={featuredProducts} linkLabel="Shop all pieces" />
      <RecommendationShelf eyebrow="Fresh on the rail" title="New arrivals." items={recNewArrivals} />
      <RecommendationShelf eyebrow="A few well-loved things" title="Best sellers." items={recBestSellers} />
      <CompleteTheLook />
      <RecommendationShelf eyebrow="Moving through the store" title="Trending now." items={recTrending} />
      <RecommendationShelf eyebrow="Your recent trail" title="Recently viewed." items={recentProducts} />
      <RecommendationShelf eyebrow="Picked around your taste" title="You may also like." items={youMayLike} />
      <RecommendationShelf eyebrow="Chosen for your rotation" title="Recommended for you." items={personalized.length ? personalized : recBestSellers} />
      <section className="section-block combo-section" id="combo-offers"><div className="section-heading"><div><span className="eyebrow">Bundle and save</span><h2>Combo offers.</h2></div><span className="why-aside">Curated sets, priced together.</span></div><div className="combo-grid">{comboOffers.map((offer) => <article className="combo-offer" key={offer.slug}><h3>{offer.name}</h3><div className="combo-items">{offer.productIds.map((productId) => { const product = products.find((item) => item.id === productId); return product && <Link className="combo-item" key={productId} to={`/products/${product.id}`}>{product.name}</Link> })}</div><div className="combo-pricing"><div><span>Original Price</span><del>{formatPrice(offer.originalPrice)}</del></div><div><span>Combo Price</span><strong>{formatPrice(offer.comboPrice)}</strong></div><div><span>You Save</span><strong>{formatPrice(offer.originalPrice - offer.comboPrice)}</strong></div></div></article>)}</div></section>
      <section className="discount-band"><div className="discount-copy"><span className="eyebrow discount-eyebrow">A little extra / limited offer</span><span className="discount-label">20% off</span><h2>Good fit.<br /><em>Better price.</em></h2><p>Meet the Everyday Chino: an easy, reliable fit in soft garment-washed cotton. A good time to add one to the rotation.</p><div className="discount-price"><strong>{formatPrice(discountProduct.price)}</strong><del>{formatPrice(discountProduct.compareAt)}</del></div><Link to={`/products/${discountProduct.id}`} className="button button-light">Shop the offer <ArrowRight size={17} /></Link></div><Link to={`/products/${discountProduct.id}`} className="discount-product-image" aria-label={`Shop ${discountProduct.name}`}><img src={discountProduct.image} alt="Everyday Chino in moss" loading="lazy" /><span className="discount-sticker">20%<br />OFF</span></Link></section>
      <section className="manifesto-band"><div className="manifesto-image"><img src={publicAssetPath('/clothing-images/clothing-086.jpg')} alt="Printed shirt from the collection" loading="lazy" /></div><div className="manifesto-copy"><span className="eyebrow">A little less, a lot more wear</span><h2>Buy less.<br /><em>Wear it out.</em></h2><p>We make thoughtful clothing with useful details, dependable fabrics, and no expiration date. Good design should get better with you.</p><Link to="/shop" className="button button-outline">Our everyday edit <ArrowRight size={17} /></Link><span className="manifesto-number">CF / 026</span></div></section>
      <section className="service-strip"><div><span className="service-icon">01</span><strong>Free shipping over ₹5,000</strong><span>Easy on the way there.</span></div><div><span className="service-icon">02</span><strong>30-day returns</strong><span>Take your time getting to know it.</span></div><div><span className="service-icon">03</span><strong>Made to last</strong><span>Quality you can feel.</span></div></section>
      <section className="why-section"><div className="section-heading"><div><span className="eyebrow">The Common Form difference</span><h2>Why choose us?</h2></div><span className="why-aside">Less noise. More good wears.</span></div><div className="why-grid"><article><span className="why-index">01</span><h3>Fit for real life</h3><p>Room to move, shape where it counts, and sizing that stays straightforward.</p></article><article><span className="why-index">02</span><h3>Made to stay</h3><p>Dependable fabrics and useful details, chosen to earn their place in your weekly rotation.</p></article><article><span className="why-index">03</span><h3>Easy by design</h3><p>Free shipping over ₹5,000, simple 30-day returns, and a real person when you need help.</p></article></div></section>
      <section className="review-section"><div className="section-heading"><div><span className="eyebrow">Wearing notes / sample reviews</span><h2>Kind words, good company.</h2></div><div className="review-rating"><strong>4.9</strong><span><span aria-label="5 out of 5 stars">★★★★★</span><small>Sample rating</small></span></div></div><div className="review-grid">{reviews.map((review) => <article className="review-card" key={review.name}><div className="review-stars" aria-label="5 out of 5 stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={13} fill="currentColor" />)}</div><blockquote>“{review.quote}”</blockquote><div className="review-byline"><strong>{review.name}</strong><span>{review.item}</span></div></article>)}</div></section>
      <NewsletterSection />
    </>
  )
}

function ProductShelf({ eyebrow, title, items, linkLabel }) {
  return <section className="section-block product-section merch-section"><div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><Link to="/shop" className="text-link">{linkLabel} <ArrowUpRight size={16} /></Link></div><div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div></section>
}

function NewsletterSection() {
  const [subscribed, setSubscribed] = useState(false)
  return <section className="newsletter-section"><div><span className="eyebrow">A good note, now and then</span><h2>Get dressed in the loop.</h2><p>New pieces, useful ideas, and the occasional good offer. No noise.</p></div><form className="home-newsletter-form" onSubmit={(event) => { event.preventDefault(); setSubscribed(true) }}><label className="visually-hidden" htmlFor="home-newsletter-email">Email address</label><input id="home-newsletter-email" type="email" placeholder="Your email address" required /><button type="submit" aria-label="Subscribe to the newsletter"><ArrowUpRight size={19} /></button>{subscribed && <span className="home-newsletter-success" role="status">You're on the list. See you soon.</span>}</form></section>
}