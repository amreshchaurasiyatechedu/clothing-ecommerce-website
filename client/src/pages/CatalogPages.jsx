import { ArrowLeft, ArrowRight, Check, Heart, Minus, PackageCheck, Plus, Ruler, Share2, ShoppingBag, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard.jsx'
import { ProductReviews } from '../components/ProductReviews.jsx'
import { CompleteTheLook } from '../components/CompleteTheLook.jsx'
import { RecommendationShelf } from '../components/RecommendationShelf.jsx'
import { mapRecommendationProducts } from '../components/recommendationProducts.js'
import { useStore } from '../context/StoreContext.jsx'
import { apparelSizeGuide, catalogCategories, colorOptions, collections, discountCollections, fabricOptions, fitOptions, formatPrice, occasionOptions, priceBands, products, seasonOptions, shoeSizeGuide, waistSizeGuide } from '../data/products.js'
import { apiAssetUrl, apiRequest } from '../lib/authApi.js'

const searchStopWords = new Set(['a', 'an', 'the', 'for', 'men', 'wear', 'outfit', 'outfits', 'clothes', 'clothing'])
const discountFilters = [
  { value: 'sale', label: 'On sale' }, { value: '10-plus', label: '10% off or more' },
  { value: '20-plus', label: '20% off or more' }, { value: '30-plus', label: '30% off or more' },
  { value: '40-plus', label: '40% off or more' }, { value: 'clearance', label: 'Clearance' },
]
const availabilityFilters = [{ value: 'in-stock', label: 'In stock' }, { value: 'out-of-stock', label: 'Out of stock' }]

function sellingPrice(product) {
  return product.discountPrice != null ? Number(product.discountPrice) : Number(product.price) || 0
}

function productDiscount(product) {
  if (product.discountPercentage != null) return Number(product.discountPercentage) || 0
  if (product.discountPercent != null) return Number(product.discountPercent) || 0
  const originalPrice = Number(product.compareAt) || 0
  const price = sellingPrice(product)
  return originalPrice > price ? Math.round((1 - price / originalPrice) * 100) : 0
}

function normalizedValues(values) {
  return (Array.isArray(values) ? values : [values]).filter(Boolean).map((value) => String(value).trim().toLowerCase())
}

function normalizeDatabaseProduct(product) {
  const colors = product.colors ?? []
  const images = (product.images ?? []).map(apiAssetUrl).filter(Boolean)
  const discountPrice = product.discountPrice != null ? Number(product.discountPrice) : null
  const selling = discountPrice ?? (Number(product.price) || 0)
  const fabric = product.fabric || product.material || ''
  return {
    ...product,
    id: product.productId,
    price: selling,
    compareAt: discountPrice !== null ? Number(product.price) : null,
    discountPrice: null,
    discountPercent: Number(product.discountPercentage) || 0,
    discountPercentage: Number(product.discountPercentage) || 0,
    image: images[0] ?? '',
    alternate: images[1] ?? images[0] ?? '',
    images,
    color: colors[0] ?? '',
    colors,
    fabric,
    material: fabric,
    colorFilters: colors,
    fabricFilters: fabric ? [fabric] : [],
    occasion: product.occasion ?? [],
    occasionFilters: product.occasion ?? [],
    season: product.season ?? [],
    collectionSlugs: [],
    label: product.isNewArrival ? 'New arrival' : '',
    isNew: Boolean(product.isNewArrival),
  }
}

function normalizeCatalogText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\bmen['’]s\b/g, ' ')
    .replace(/\bt[\s-]?shirts?\b/g, ' tshirt ')
    .replace(/\btees?\b/g, ' tshirt ')
    .replace(/\bshirts\b/g, ' shirt ')
    .replace(/\bjeans\b/g, ' jean ')
    .replace(/\bpants\b/g, ' pant ')
    .replace(/\bkurta[s]?\b/g, ' kurta ')
    .replace(/[’']/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseNaturalSearch(query) {
  const budgetMatch = /\b(?:under|below)\s+₹?\s*([\d,]+)/i.exec(query)
  const text = budgetMatch ? query.replace(budgetMatch[0], ' ') : query
  const tokens = normalizeCatalogText(text).split(' ').filter((token) => token && !searchStopWords.has(token))
  return { tokens, maximumPrice: budgetMatch ? Number(budgetMatch[1].replaceAll(',', '')) : null }
}

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') || ''
  const requestedCategory = searchParams.get('category') || 'All'
  const [storefrontCategories, setStorefrontCategories] = useState([])
  const requestedCollection = searchParams.get('collection') || ''
  const activeCollection = collections.find((collection) => collection.slug === requestedCollection)
  const requestedDeal = searchParams.get('deal') || ''
  const activeDeal = discountCollections.find((deal) => deal.slug === requestedDeal && deal.kind !== 'combo')
  const requestedSubcategory = searchParams.get('subcategory') || ''
  const [productMetadata, setProductMetadata] = useState({})
  const [databaseProducts, setDatabaseProducts] = useState([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const sort = searchParams.get('sort') || 'newest'
  const selectedSizes = (searchParams.get('size') || '').split(',').filter(Boolean)
  const selectedColors = (searchParams.get('color') || '').split(',').filter(Boolean)
  const selectedBrands = (searchParams.get('brand') || '').split(',').filter(Boolean)
  const selectedMaterials = (searchParams.get('material') || '').split(',').filter(Boolean)
  const selectedOccasions = (searchParams.get('occasion') || '').split(',').filter(Boolean)
  const selectedSeasons = (searchParams.get('season') || '').split(',').filter(Boolean)
  const selectedFits = (searchParams.get('fit') || '').split(',').filter(Boolean)
  const selectedBudgets = (searchParams.get('budget') || '').split(',').filter(Boolean)
  const selectedDiscounts = (searchParams.get('discount') || '').split(',').filter(Boolean)
  const selectedAvailability = (searchParams.get('availability') || '').split(',').filter(Boolean)
  const minimumPrice = searchParams.get('minPrice') || ''
  const maximumPrice = searchParams.get('maxPrice') || ''
  const minimumRating = searchParams.get('rating') || ''
  const localProductIds = new Set(products.map((product) => product.id))
  const localProductNames = new Set(products.map((product) => product.name.trim().toLowerCase()))
  const databaseOnlyProducts = databaseProducts.filter((product) => !localProductIds.has(product.id) && !localProductNames.has(product.name.trim().toLowerCase()))
  const catalogProducts = [...products, ...databaseOnlyProducts]
  const metadataValues = Object.values(productMetadata)
  const sizes = [...new Set([...catalogProducts.flatMap((product) => product.sizes ?? []), ...metadataValues.flatMap((product) => product.sizes ?? [])])].sort()
  const colors = [...new Set([...colorOptions, ...catalogProducts.flatMap((product) => product.colors ?? []), ...metadataValues.flatMap((product) => product.colors ?? [])])].sort()
  const brands = [...new Set([...catalogProducts.map((product) => product.brand), ...metadataValues.map((product) => product.brand)].filter(Boolean))].sort()
  const materials = [...new Set([...fabricOptions, ...catalogProducts.flatMap((product) => [product.fabric, product.material]), ...metadataValues.flatMap((product) => [product.fabric, product.material])].filter(Boolean))].sort()
  const occasions = [...new Set([...occasionOptions, ...catalogProducts.flatMap((product) => product.occasion ?? []), ...metadataValues.flatMap((product) => product.occasion ?? [])])].sort()
  const seasons = [...new Set([...seasonOptions, ...catalogProducts.flatMap((product) => product.season ?? []), ...metadataValues.flatMap((product) => product.season ?? [])])].sort()
  const fits = [...new Set([...fitOptions, ...catalogProducts.map((product) => product.fit), ...metadataValues.map((product) => product.fit)].filter(Boolean))].sort()
  const availableCategories = storefrontCategories.length ? storefrontCategories : catalogCategories
  const subcategories = requestedCategory === 'All'
    ? [...new Set(availableCategories.flatMap((category) => (category.subcategories ?? []).map((subcategory) => subcategory.name ?? subcategory)))].sort()
    : availableCategories.find((category) => category.name === requestedCategory)?.subcategories?.map((subcategory) => subcategory.name ?? subcategory) ?? []
  const categoryNames = [...new Set(availableCategories.map((category) => category.name))]

  useEffect(() => {
    let active = true
    apiRequest('/products?page=1&limit=100', { auth: false }).then(async (result) => {
      if (!active) return
      const pages = await Promise.all(Array.from({ length: Math.max(0, (result.pagination?.totalPages ?? 1) - 1) }, (_, index) =>
        apiRequest(`/products?page=${index + 2}&limit=100`, { auth: false }),
      ))
      if (!active) return
      const allProducts = [...(result.data ?? []), ...pages.flatMap((page) => page.data ?? [])]
      const metadata = {}
      for (const product of allProducts) {
        const details = {
          rating: Number(product.rating) || 0,
          reviewCount: Number(product.reviewCount) || product.reviews?.length || 0,
          createdAt: product.createdAt ?? null,
          category: product.category,
          subcategory: product.subcategory,
          brand: product.brand,
          discountPrice: product.discountPrice,
          discountPercentage: product.discountPercentage,
          stock: product.stock,
          sizes: product.sizes,
          colors: product.colors,
          fabric: product.fabric,
          material: product.material,
          fit: product.fit,
          occasion: product.occasion,
          season: product.season,
          isNewArrival: product.isNewArrival,
        }
        if (product.productId) metadata[product.productId] = details
        if (product.name) metadata[product.name.trim().toLowerCase()] = details
      }
      setProductMetadata(metadata)
      setDatabaseProducts([...new Map(allProducts.map((product) => [product.productId, normalizeDatabaseProduct(product)])).values()])
    }).catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    apiRequest('/categories', { auth: false }).then((result) => {
      if (active) setStorefrontCategories(result.data ?? [])
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const updateParam = (key, value) => setSearchParams((current) => {
    const next = new URLSearchParams(current)
    if (value) next.set(key, value)
    else next.delete(key)
    return next
  }, { replace: true })
  const selectCategory = (category) => {
    setFiltersOpen(false)
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (category === 'All') next.delete('category')
      else next.set('category', category)
      next.delete('subcategory')
      next.delete('collection')
      next.delete('deal')
      return next
    }, { replace: true })
  }
  const toggleOption = (key, selected, value) => {
    const next = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]
    updateParam(key, next.join(','))
  }
  const clearFilters = () => {
    setFiltersOpen(false)
    setSearchParams(query ? { q: query } : {})
  }
  const { tokens: searchTokens, maximumPrice: searchMaximumPrice } = parseNaturalSearch(query)
  const filtered = catalogProducts.filter((product) => {
    const metadata = productMetadata[product.productId ?? product.id] ?? productMetadata[product.name.trim().toLowerCase()]
    const category = metadata?.category ?? product.category
    const subcategory = metadata?.subcategory ?? product.subcategory
    const price = metadata?.discountPrice != null ? Number(metadata.discountPrice) : sellingPrice(product)
    const searchText = normalizeCatalogText([
      product.name, metadata?.brand ?? product.brand, category, subcategory, product.description,
      metadata?.material ?? product.material, metadata?.fabric, metadata?.fit ?? product.fit,
      product.color, product.colors?.join(' '), metadata?.colors?.join(' '), product.colorFilters?.join(' '), product.fabricFilters?.join(' '),
      product.occasionFilters?.join(' '), metadata?.occasion?.join(' '), metadata?.season?.join(' '), product.tags?.join(' '), price,
    ].join(' '))
    const matchesQuery = searchTokens.every((token) => searchText.includes(token))
    const matchesSearchPrice = searchMaximumPrice === null || price <= searchMaximumPrice
    const matchesCategory = requestedCategory === 'All' || (requestedCategory === 'Clothing' && category !== 'Accessories') || (requestedCategory === 'New arrivals' && Boolean(product.isNew || product.label === 'New arrival' || metadata?.isNewArrival)) || category === requestedCategory
    const matchesCollection = !requestedCollection || product.collectionSlugs.includes(requestedCollection)
    const matchesSubcategory = !requestedSubcategory || subcategory === requestedSubcategory
    const matchesPrice = (minimumPrice === '' || price >= Number(minimumPrice)) && (maximumPrice === '' || price <= Number(maximumPrice))
    const matchesBudget = !selectedBudgets.length || selectedBudgets.some((slug) => {
      const band = priceBands.find((option) => option.slug === slug)
      return band && price >= band.min && (band.max === null || price <= band.max)
    })
    const discountPercent = metadata?.discountPercentage ?? productDiscount(product)
    const matchesDeal = !activeDeal
      || (activeDeal.kind === 'under-price' && price <= activeDeal.ceiling)
      || (activeDeal.kind === 'percent' && discountPercent === activeDeal.percent)
      || (activeDeal.kind === 'clearance' && product.isClearance)
    const matchesDiscount = !selectedDiscounts.length || selectedDiscounts.some((discount) => {
      if (discount === 'sale') return discountPercent > 0
      if (discount === '10-plus') return discountPercent >= 10
      if (discount === '20-plus') return discountPercent >= 20
      if (discount === '30-plus') return discountPercent >= 30
      if (discount === '40-plus') return discountPercent >= 40
      return discount === 'clearance' && product.isClearance
    })
    const stock = metadata?.stock ?? product.stock
    const matchesAvailability = !selectedAvailability.length || selectedAvailability.some((availability) => availability === 'in-stock' ? stock > 0 : stock <= 0)
    const matchesSize = !selectedSizes.length || selectedSizes.some((size) => normalizedValues(metadata?.sizes ?? product.sizes).includes(size.toLowerCase()))
    const productColors = [
      ...normalizedValues(metadata?.colors ?? product.colors),
      ...normalizedValues(product.colorFilters),
      ...normalizedValues(product.color),
    ]
    const matchesColor = !selectedColors.length || selectedColors.some((color) => productColors.includes(color.toLowerCase()))
    const brand = metadata?.brand ?? product.brand
    const matchesBrand = !selectedBrands.length || selectedBrands.some((selected) => selected.toLowerCase() === brand?.toLowerCase())
    const materialsForProduct = [metadata?.fabric, metadata?.material, product.material, ...(product.fabricFilters ?? [])]
    const matchesMaterial = !selectedMaterials.length || selectedMaterials.some((material) => normalizedValues(materialsForProduct).includes(material.toLowerCase()))
    const occasionsForProduct = [...(metadata?.occasion ?? product.occasion ?? []), ...(product.occasionFilters ?? [])]
    const matchesOccasion = !selectedOccasions.length || selectedOccasions.some((occasion) => normalizedValues(occasionsForProduct).includes(occasion.toLowerCase()))
    const seasonsForProduct = metadata?.season ?? product.season ?? []
    const matchesSeason = !selectedSeasons.length || selectedSeasons.some((season) => normalizedValues(seasonsForProduct).includes(season.toLowerCase()))
    const fit = metadata?.fit ?? product.fit
    const matchesFit = !selectedFits.length || selectedFits.some((selected) => selected.toLowerCase() === fit?.toLowerCase())
    const rating = metadata?.rating ?? product.rating ?? 0
    const matchesRating = minimumRating === '' || rating >= Number(minimumRating)
    return matchesQuery && matchesSearchPrice && matchesCategory && matchesCollection && matchesSubcategory && matchesPrice && matchesBudget && matchesDeal && matchesDiscount && matchesAvailability && matchesSize && matchesColor && matchesBrand && matchesMaterial && matchesOccasion && matchesSeason && matchesFit && matchesRating
  })
  const sorted = [...filtered].sort((first, second) => {
    const firstMetadata = productMetadata[first.id] ?? productMetadata[first.name.trim().toLowerCase()]
    const secondMetadata = productMetadata[second.id] ?? productMetadata[second.name.trim().toLowerCase()]
    const firstRating = firstMetadata?.rating ?? first.rating ?? 0
    const secondRating = secondMetadata?.rating ?? second.rating ?? 0
    if (sort === 'price-low') return sellingPrice(first) - sellingPrice(second)
    if (sort === 'price-high') return sellingPrice(second) - sellingPrice(first)
    if (sort === 'popular') return Number(second.isBestSeller) - Number(first.isBestSeller) || secondRating - firstRating
    if (sort === 'rating') return secondRating - firstRating
    if (sort === 'newest') {
      const firstDate = firstMetadata?.createdAt ? new Date(firstMetadata.createdAt).getTime() : 0
      const secondDate = secondMetadata?.createdAt ? new Date(secondMetadata.createdAt).getTime() : 0
      return secondDate - firstDate || Number(second.isNew) - Number(first.isNew)
    }
    return 0
  })
  const hasFilters = Boolean(requestedCategory !== 'All' || requestedCollection || requestedDeal || requestedSubcategory || minimumPrice || maximumPrice || selectedBudgets.length || selectedDiscounts.length || selectedAvailability.length || selectedSizes.length || selectedColors.length || selectedBrands.length || selectedMaterials.length || selectedOccasions.length || selectedSeasons.length || selectedFits.length || minimumRating)
  const activeCategory = storefrontCategories.find((category) => category.name === requestedCategory)

  return (
    <section className="catalog-page page-shell">
      <div className={`catalog-banner${activeCategory?.bannerUrl ? ' has-category-banner' : ''}`}>{activeCategory?.bannerUrl && <img className="catalog-banner-image" src={apiAssetUrl(activeCategory.bannerUrl)} alt="" />}<span className="eyebrow">{activeCollection ? 'Curated Indian market edit' : activeDeal ? 'Selected offers' : activeCategory?.menuLabel || activeCategory?.name || 'A wardrobe, well considered'}</span><h1>{activeCollection?.name ?? activeDeal?.name ?? activeCategory?.menuLabel ?? activeCategory?.name ?? <>Good things<br /><em>to wear.</em></>}</h1><p>{activeCollection?.description ?? activeDeal?.description ?? activeCategory?.description ?? 'Useful, dependable pieces for every version of the everyday.'}</p></div>
      <div className="catalog-toolbar"><div className="catalog-count">{sorted.length} {sorted.length === 1 ? 'product' : 'products'} found</div><div className="catalog-toolbar-actions"><label className="sort-control"><span>Sort</span><select value={sort} onChange={(event) => updateParam('sort', event.target.value === 'newest' ? '' : event.target.value)}><option value="newest">Newest</option><option value="popular">Popular</option><option value="rating">Highest rated</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label><button className="catalog-filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls="catalog-filter-sidebar" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={15} /> Filters{hasFilters && <span>On</span>}</button></div></div>
      <div className="catalog-layout">
        {filtersOpen && <button className="catalog-filter-backdrop" type="button" aria-label="Close filters" onClick={() => setFiltersOpen(false)} />}
        <aside id="catalog-filter-sidebar" className={`catalog-filter-sidebar${filtersOpen ? ' is-open' : ''}`} aria-label="Product filters" aria-modal={filtersOpen ? 'true' : undefined} role={filtersOpen ? 'dialog' : 'complementary'}>
          <div className="filter-sidebar-heading"><h2>Filters</h2><button className="icon-button filter-sidebar-close" type="button" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X size={18} /></button></div>
          <div className="catalog-filterbar">
            <details className="catalog-filter"><summary>Category</summary><div className="catalog-filter-options">{['All', 'Clothing', 'New arrivals', ...categoryNames].map((category) => <label key={category}><input type="radio" name="catalog-category" checked={requestedCategory === category} onChange={() => selectCategory(category)} />{category}</label>)}</div></details>
            <details className="catalog-filter"><summary>Subcategory{subcategories.includes(requestedSubcategory) && <span>1</span>}</summary><div className="catalog-filter-options">{subcategories.map((subcategory) => <label key={subcategory}><input type="checkbox" checked={requestedSubcategory === subcategory} onChange={() => updateParam('subcategory', requestedSubcategory === subcategory ? '' : subcategory)} />{subcategory}</label>)}</div></details>
            <details className="catalog-filter"><summary>Price{selectedBudgets.length > 0 && <span>{selectedBudgets.length}</span>}</summary><div className="catalog-filter-options"><label className="price-range-filter"><span>Custom range</span><div><input type="number" min="0" step="100" aria-label="Minimum price" placeholder="Min ₹" value={minimumPrice} onChange={(event) => updateParam('minPrice', event.target.value)} /><span>to</span><input type="number" min="0" step="100" aria-label="Maximum price" placeholder="Max ₹" value={maximumPrice} onChange={(event) => updateParam('maxPrice', event.target.value)} /></div></label>{priceBands.map((band) => <label key={band.slug}><input type="checkbox" checked={selectedBudgets.includes(band.slug)} onChange={() => toggleOption('budget', selectedBudgets, band.slug)} />{band.label}</label>)}</div></details>
            <details className="catalog-filter"><summary>Brand{selectedBrands.length > 0 && <span>{selectedBrands.length}</span>}</summary><div className="catalog-filter-options">{brands.map((brand) => <label key={brand}><input type="checkbox" checked={selectedBrands.includes(brand)} onChange={() => toggleOption('brand', selectedBrands, brand)} />{brand}</label>)}</div></details>
            <details className="catalog-filter"><summary>Size{selectedSizes.length > 0 && <span>{selectedSizes.length}</span>}</summary><div className="catalog-filter-options">{sizes.map((size) => <label key={size}><input type="checkbox" checked={selectedSizes.includes(size)} onChange={() => toggleOption('size', selectedSizes, size)} />{size}</label>)}</div></details>
            <details className="catalog-filter"><summary>Color{selectedColors.length > 0 && <span>{selectedColors.length}</span>}</summary><div className="catalog-filter-options">{colors.map((color) => <label key={color}><input type="checkbox" checked={selectedColors.includes(color)} onChange={() => toggleOption('color', selectedColors, color)} />{color}</label>)}</div></details>
            <details className="catalog-filter"><summary>Fit{selectedFits.length > 0 && <span>{selectedFits.length}</span>}</summary><div className="catalog-filter-options">{fits.map((fit) => <label key={fit}><input type="checkbox" checked={selectedFits.includes(fit)} onChange={() => toggleOption('fit', selectedFits, fit)} />{fit}</label>)}</div></details>
            <details className="catalog-filter"><summary>Fabric{selectedMaterials.length > 0 && <span>{selectedMaterials.length}</span>}</summary><div className="catalog-filter-options">{materials.map((material) => <label key={material}><input type="checkbox" checked={selectedMaterials.includes(material)} onChange={() => toggleOption('material', selectedMaterials, material)} />{material}</label>)}</div></details>
            <details className="catalog-filter"><summary>Occasion{selectedOccasions.length > 0 && <span>{selectedOccasions.length}</span>}</summary><div className="catalog-filter-options">{occasions.map((occasion) => <label key={occasion}><input type="checkbox" checked={selectedOccasions.includes(occasion)} onChange={() => toggleOption('occasion', selectedOccasions, occasion)} />{occasion}</label>)}</div></details>
            <details className="catalog-filter"><summary>Season{selectedSeasons.length > 0 && <span>{selectedSeasons.length}</span>}</summary><div className="catalog-filter-options">{seasons.map((season) => <label key={season}><input type="checkbox" checked={selectedSeasons.includes(season)} onChange={() => toggleOption('season', selectedSeasons, season)} />{season}</label>)}</div></details>
            <details className="catalog-filter"><summary>Discount{selectedDiscounts.length > 0 && <span>{selectedDiscounts.length}</span>}</summary><div className="catalog-filter-options">{discountFilters.map((discount) => <label key={discount.value}><input type="checkbox" checked={selectedDiscounts.includes(discount.value)} onChange={() => toggleOption('discount', selectedDiscounts, discount.value)} />{discount.label}</label>)}</div></details>
            <details className="catalog-filter"><summary>Rating</summary><div className="catalog-filter-options"><label className="rating-filter"><span>Minimum rating</span><select value={minimumRating} onChange={(event) => updateParam('rating', event.target.value)}><option value="">Any rating</option><option value="4">4 stars & up</option><option value="3">3 stars & up</option><option value="2">2 stars & up</option><option value="1">1 star & up</option></select></label></div></details>
            <details className="catalog-filter"><summary>Availability{selectedAvailability.length > 0 && <span>{selectedAvailability.length}</span>}</summary><div className="catalog-filter-options">{availabilityFilters.map((availability) => <label key={availability.value}><input type="checkbox" checked={selectedAvailability.includes(availability.value)} onChange={() => toggleOption('availability', selectedAvailability, availability.value)} />{availability.label}</label>)}</div></details>
            {hasFilters && <button type="button" className="clear-filters" onClick={clearFilters}>Clear All Filters</button>}
          </div>
        </aside>
        <div className="catalog-results">
          {query && <p className="search-summary">Showing results for <strong>“{query}”</strong> <button type="button" onClick={() => setSearchParams({})}>Clear search</button></p>}
          {sorted.length ? <div className="product-grid catalog-grid">{sorted.map((product) => {
            const metadata = productMetadata[product.id] ?? productMetadata[product.name.trim().toLowerCase()]
            return <ProductCard key={product.id} product={product} rating={metadata?.rating ?? product.rating ?? 0} reviewCount={metadata?.reviewCount ?? product.reviewCount ?? product.reviews?.length ?? 0} />
          })}</div> : <div className="empty-state"><span className="eyebrow">No matches, yet</span><h2>No products found matching your selected filters.</h2><p>Adjust your search or filters to see more pieces.</p><button className="button button-dark" type="button" onClick={clearFilters}>Clear Filters</button></div>}
        </div>
      </div>
    </section>
  )
}

export function ProductDetailsPage() {
  const { productId } = useParams()
  return <ProductDetailsContent key={productId} productId={productId} />
}

function ProductDetailsContent({ productId }) {
  const localProduct = products.find((item) => item.id === productId)
  const [databaseProduct, setDatabaseProduct] = useState(null)
  const { addToCart, wishlist, toggleWishlist } = useStore()
  const navigate = useNavigate()
  const product = localProduct ?? databaseProduct
  const [size, setSize] = useState(product?.sizes?.includes('M') ? 'M' : product?.sizes?.[0] ?? 'M')
  const [color, setColor] = useState(product?.colors?.[0] ?? product?.color ?? '')
  const [quantity, setQuantity] = useState(1)
  const [activeImage, setActiveImage] = useState(0)
  const [shareStatus, setShareStatus] = useState('')
  const [reviewSummary, setReviewSummary] = useState(null)
  const [customersAlsoBought, setCustomersAlsoBought] = useState([])
  const sizeGuideRef = useRef(null)
  useEffect(() => {
    if (localProduct) return undefined
    let active = true
    apiRequest(`/products/${encodeURIComponent(productId)}`, { auth: false })
      .then((result) => { if (active) setDatabaseProduct(normalizeDatabaseProduct(result.data)) })
      .catch(() => { if (active) setDatabaseProduct(null) })
    return () => { active = false }
  }, [productId, localProduct])
  useEffect(() => {
    if (!product) return undefined
    let active = true
    try {
      const saved = JSON.parse(window.localStorage.getItem('common-form-recently-viewed') || '[]')
      const viewed = Array.isArray(saved) ? saved : []
      window.localStorage.setItem('common-form-recently-viewed', JSON.stringify([product.id, ...viewed.filter((id) => id !== product.id)].slice(0, 12)))
    } catch {}
    apiRequest(`/products/${encodeURIComponent(productId)}/recommendations?type=customers-also-bought`, { auth: false })
      .then((result) => { if (active) setCustomersAlsoBought(mapRecommendationProducts(result.data)) })
      .catch(() => {})
    return () => { active = false }
  }, [productId, product])
  if (!product) return <section className="empty-state"><span className="eyebrow">Piece not found</span><h1>Looks like it moved on.</h1><Link to="/shop" className="button button-dark">Back to the shop</Link></section>

  const images = product.images?.length ? product.images : [product.image, product.alternate].filter(Boolean)
  const sizes = product.sizes?.length ? product.sizes : ['S', 'M', 'L', 'XL']
  const colors = product.colors?.length ? product.colors : [product.color]
  const specifications = product.specifications ?? [
    ['Category', product.category],
    ['Brand', product.brand ?? 'Common Form'],
    ['Available sizes', sizes.join(', ')],
    ['Available colors', colors.join(', ')],
  ]
  const stock = product.stock ?? 10
  const price = product.discountPrice ?? product.price
  const originalPrice = product.discountPrice ? product.price : product.compareAt
  const discount = originalPrice ? Math.round((1 - price / originalPrice) * 100) : 0
  const reviewRating = reviewSummary?.rating ?? 0
  const reviewCount = reviewSummary?.reviewCount ?? 0
  const relatedProducts = products
    .filter((item) => item.id !== product.id)
    .sort((first, second) => (Number(second.category === product.category) * 4 + Number(second.fit === product.fit) * 2 + second.occasion.filter((occasion) => product.occasion.includes(occasion)).length)
      - (Number(first.category === product.category) * 4 + Number(first.fit === product.fit) * 2 + first.occasion.filter((occasion) => product.occasion.includes(occasion)).length))
    .slice(0, 4)
  const saved = wishlist.includes(product.id)
  const handleAddToCart = async (buyNow = false) => {
    const added = await addToCart(product, size, color, quantity)
    if (buyNow && added) navigate('/checkout')
  }
  const shareProduct = async () => {
    try {
      if (navigator.share) await navigator.share({ title: product.name, url: window.location.href })
      else {
        await navigator.clipboard.writeText(window.location.href)
        setShareStatus('Link copied')
      }
    } catch (error) {
      if (error.name !== 'AbortError') setShareStatus('Unable to share this link')
    }
  }

  return (
    <section className="product-detail page-shell">
      <Link to="/shop" className="back-link"><ArrowLeft size={15} /> Back to all pieces</Link>
      <div className="detail-layout">
        <div className="detail-gallery">
          <div className="detail-main-image"><img src={images[activeImage]} alt={`${product.name} in ${color}`} /></div>
          <div className="detail-thumbnails" aria-label="Product images">{images.map((src, index) => <button className={activeImage === index ? 'thumbnail active' : 'thumbnail'} type="button" key={src} onClick={() => setActiveImage(index)} aria-label={`View product image ${index + 1}`} aria-pressed={activeImage === index}><img src={src} alt="" /></button>)}</div>
        </div>
        <div className="detail-copy">
          <div className="detail-topline"><span className="eyebrow">{product.category} / {product.brand ?? 'Common Form'}</span><button type="button" className="share-button" onClick={shareProduct} aria-label="Share product"><Share2 size={16} /><span>{shareStatus || 'Share'}</span></button></div>
          <span className="detail-brand">{product.brand ?? 'Common Form'}</span>
          <h1>{product.name}</h1>
          <a className="detail-rating-link" href="#customer-reviews"><span className="rating-stars" aria-label={`${reviewRating} out of 5 stars`}>{'★'.repeat(Math.round(reviewRating))}{'☆'.repeat(5 - Math.round(reviewRating))}</span><strong>{reviewRating.toFixed(1)}</strong><span>({reviewCount} reviews)</span></a>
          <div className="detail-price"><strong>{formatPrice(price)}</strong>{originalPrice && <del>{formatPrice(originalPrice)}</del>}{discount > 0 && <span className="discount-chip">-{discount}%</span>}</div>
          <p className="detail-description">{product.description}</p>
          <p className="detail-fabric"><strong>Fabric</strong><span>{product.material}</span></p>
          <div className="variant-block"><div className="variant-heading"><span>Color</span><strong>{color}</strong></div><div className="color-options" role="group" aria-label="Choose a color">{colors.map((option, index) => <button type="button" key={option} className={`color-option${color === option ? ' selected' : ''}`} style={{ '--swatch-color': product.swatchColors?.[index] ?? ['#a7bbc5', '#f3f0e8', '#303b4d', '#68765e'][index % 4] }} onClick={() => setColor(option)} aria-label={option} aria-pressed={color === option}><span /></button>)}</div></div>
          <div className="variant-block"><div className="variant-heading"><span>Size</span><button type="button" className="text-link size-guide" aria-haspopup="dialog" onClick={() => sizeGuideRef.current?.showModal()}><Ruler size={14} /> Size guide</button></div><div className="size-options" role="group" aria-label="Choose a size">{sizes.map((option) => <button type="button" key={option} className={size === option ? 'size-option selected' : 'size-option'} onClick={() => setSize(option)} aria-pressed={size === option}>{option}</button>)}</div></div>
          <div className={`stock-status${stock <= 3 ? ' low-stock' : ''}`}>{stock > 0 ? <><span className="stock-dot" />{stock <= 3 ? `Only ${stock} left in this color` : 'In stock and ready to ship'}</> : 'Currently out of stock'}</div>
          <div className="purchase-row"><div className="quantity-selector" aria-label="Quantity"><button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1}><Minus size={15} /></button><span>{quantity}</span><button type="button" aria-label="Increase quantity" onClick={() => setQuantity((current) => Math.min(Math.max(stock, 1), current + 1))} disabled={quantity >= stock}><Plus size={15} /></button></div><button className="button button-dark add-to-bag" type="button" onClick={() => handleAddToCart()} disabled={stock <= 0}><ShoppingBag size={17} /> Add to cart <span>{formatPrice(price * quantity)}</span></button></div>
          <button className="button button-buy-now" type="button" onClick={() => handleAddToCart(true)} disabled={stock <= 0}>Buy now <ArrowRight size={17} /></button>
          <button className={`save-detail${saved ? ' is-saved' : ''}`} type="button" onClick={() => toggleWishlist(product)}><Heart size={17} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved to your wishlist' : 'Add to wishlist'}</button>
          <div className="detail-perks"><p><PackageCheck size={15} /> Free shipping on orders over ₹5,000</p><p><Check size={15} /> Easy returns within 30 days</p></div>
        </div>
      </div>
      <dialog ref={sizeGuideRef} className="size-guide-dialog" aria-labelledby="size-guide-title" onClick={(event) => { if (event.target === event.currentTarget) sizeGuideRef.current?.close() }}>
        <div className="size-guide-content">
          <div className="size-guide-header"><div><span className="eyebrow">India / fit reference</span><h2 id="size-guide-title">Size guide</h2><p>{product.name} · measurements in centimetres</p></div><button className="icon-button size-guide-close" type="button" aria-label="Close size guide" onClick={() => sizeGuideRef.current?.close()}><X size={18} /></button></div>
          {product.category === 'Shoes' ? <div className="size-guide-table-wrap"><table className="size-guide-table size-guide-footwear"><caption>Footwear · India / UK sizes</caption><thead><tr><th scope="col">Indian / UK size</th><th scope="col">International equivalent</th><th scope="col">Foot length</th></tr></thead><tbody>{shoeSizeGuide.map((row) => <tr className={row.size === size ? 'size-guide-selected' : ''} key={row.size}><th scope="row">{row.size}</th><td>{row.international}</td><td>{row.footLength} cm</td></tr>)}</tbody></table></div> : <div className="size-guide-table-wrap"><table className="size-guide-table"><caption>{['Jeans', 'Trousers & Pants'].includes(product.category) ? 'Jeans and trousers · waist sizes' : 'Apparel · Indian letter sizes'}</caption><thead><tr><th scope="col">Indian size</th><th scope="col">International equivalent</th><th scope="col">Chest</th><th scope="col">Shoulder</th><th scope="col">Waist</th><th scope="col">Hip</th><th scope="col">Inseam</th></tr></thead><tbody>
            {(['Jeans', 'Trousers & Pants'].includes(product.category) ? waistSizeGuide : apparelSizeGuide).map((row) => <tr className={row.size === size ? 'size-guide-selected' : ''} key={row.size}><th scope="row">{row.size}</th><td>{row.international}</td><td>{row.chest ? `${row.chest} cm` : '—'}</td><td>{row.shoulder ? `${row.shoulder} cm` : '—'}</td><td>{row.waist} cm</td><td>{row.hip} cm</td><td>{row.inseam ? `${row.inseam} cm` : '—'}</td></tr>)}
          </tbody></table></div>}
          <p className="size-guide-note">{product.category === 'Shoes' ? 'Measure from heel to the tip of the longest toe while standing.' : 'Measure around the body without pulling the tape tight. Allow for small fit differences between styles.'}</p>
        </div>
      </dialog>
      <section className="detail-information">
        <div className="information-section"><span className="eyebrow">Made for the everyday</span><h2>Product details</h2><p>{product.description}</p></div>
        <div className="information-section"><span className="eyebrow">The considered bits</span><h2>Specifications</h2><dl className="spec-list">{specifications.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
        <div className="information-section review-information" id="customer-reviews"><span className="eyebrow">Wearing notes</span><h2>Customer reviews</h2><ProductReviews productId={product.productId ?? product.id} onSummaryChange={setReviewSummary} /></div>
      </section>
      <CompleteTheLook productId={product.id} />
      <RecommendationShelf eyebrow="Frequently chosen together" title="Customers also bought." items={customersAlsoBought} />
      <RecommendationShelf eyebrow="Similar in feel and fit" title="Similar products." items={relatedProducts} />
    </section>
  )
}