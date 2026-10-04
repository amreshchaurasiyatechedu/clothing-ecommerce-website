import { useEffect, useState } from 'react'
import { Check, Star, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStore } from '../context/StoreContext.jsx'
import { apiRequest } from '../lib/authApi.js'

const formatReviewDate = (value) => value
  ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  : ''

async function loadReviewData(productId, authenticated) {
  const publicResult = await apiRequest(`/products/${encodeURIComponent(productId)}/reviews`, { auth: false })
  const buyerResult = authenticated
    ? await apiRequest(`/users/me/reviews/${encodeURIComponent(productId)}`)
    : null
  return { summary: publicResult.data, access: buyerResult?.data ?? null }
}

export function ProductReviews({ productId, onSummaryChange }) {
  const { customer, authLoading } = useStore()
  const [summary, setSummary] = useState({ rating: 0, reviewCount: 0, reviews: [] })
  const [accessState, setAccessState] = useState(null)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const access = customer?.id && accessState?.userId === customer.id ? accessState.data : null
  const refresh = async () => {
    const result = await loadReviewData(productId, Boolean(customer?.id && !authLoading))
    setSummary(result.summary)
    setAccessState({ userId: customer?.id ?? null, data: result.access })
    onSummaryChange?.({ rating: result.summary.rating, reviewCount: result.summary.reviewCount })
    setRating(result.access?.review?.rating ?? 5)
    setComment(result.access?.review?.comment ?? '')
  }

  useEffect(() => {
    let active = true
    const userId = customer?.id ?? null
    loadReviewData(productId, Boolean(userId && !authLoading))
      .then((result) => {
        if (!active) return
        setSummary(result.summary)
        setAccessState({ userId, data: result.access })
        onSummaryChange?.({ rating: result.summary.rating, reviewCount: result.summary.reviewCount })
        setRating(result.access?.review?.rating ?? 5)
        setComment(result.access?.review?.comment ?? '')
        setError('')
      })
      .catch((requestError) => { if (active) setError(requestError.message || 'Could not load product reviews.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [productId, customer?.id, authLoading, onSummaryChange])

  const submitReview = async (event) => {
    event.preventDefault()
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const path = `/products/${encodeURIComponent(productId)}/reviews${access?.review ? `/${encodeURIComponent(access.review.id)}` : ''}`
      await apiRequest(path, { method: access?.review ? 'PATCH' : 'POST', body: { rating, comment } })
      await refresh()
      setNotice(access?.review ? 'Your changes are waiting for moderator approval.' : 'Your review was submitted for approval.')
    } catch (requestError) {
      setError(requestError.message || 'Could not save your review.')
    } finally {
      setBusy(false)
    }
  }

  const deleteReview = async () => {
    if (!access?.review || !window.confirm('Delete your review?')) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/products/${encodeURIComponent(productId)}/reviews/${encodeURIComponent(access.review.id)}`, { method: 'DELETE' })
      await refresh()
      setNotice('Your review was deleted.')
    } catch (requestError) {
      setError(requestError.message || 'Could not delete your review.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="review-summary"><strong>{summary.rating.toFixed(1)}</strong><span className="rating-stars" aria-label={`${summary.rating} out of 5 stars`}>{'★'.repeat(Math.round(summary.rating))}{'☆'.repeat(5 - Math.round(summary.rating))}</span><small>{summary.reviewCount} {summary.reviewCount === 1 ? 'review' : 'reviews'}</small></div>
    {loading && <p className="review-state">Loading reviews...</p>}
    {error && <p className="review-message review-error" role="alert">{error}</p>}
    {notice && <p className="review-message review-success" role="status"><Check size={14} /> {notice}</p>}
    {!loading && <>
      {customer && (access?.eligible || access?.review) && <form className="product-review-form" onSubmit={submitReview}>
        <span className="eyebrow">{access.review ? 'Your review' : 'Verified purchase'}</span>
        <div className="review-star-picker" role="radiogroup" aria-label="Product rating">
          {Array.from({ length: 5 }, (_, index) => {
            const value = index + 1
            return <button type="button" role="radio" aria-checked={rating === value} aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`} key={value} disabled={busy} onClick={() => setRating(value)}><Star size={19} fill={value <= rating ? 'currentColor' : 'none'} /></button>
          })}
        </div>
        <label className="review-comment-field">Written review<textarea value={comment} onChange={(event) => setComment(event.target.value)} required maxLength="2000" rows="4" placeholder="What stood out about the fit, fabric, or wear?" /></label>
        <div className="review-form-actions"><button type="submit" className="button button-dark" disabled={busy}>{busy ? 'Saving...' : access.review ? 'Save changes' : 'Submit review'}</button>{access.review && <button type="button" className="text-link review-delete" disabled={busy} onClick={deleteReview}><Trash2 size={14} /> Delete review</button>}{access.review && !access.review.isApproved && <small>Awaiting moderator approval</small>}</div>
      </form>}
      {!customer && !authLoading && <p className="review-state"><Link to="/login">Sign in</Link> to review a product you purchased.</p>}
      {customer && access && !access.eligible && !access.review && <p className="review-state">Reviews are available after a paid purchase or delivery of a cash-on-delivery order.</p>}
      <div className="customer-reviews">{summary.reviews.map((review) => <article className="customer-review" key={review.id}><div className="customer-review-rating" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={12} fill={index < review.rating ? 'currentColor' : 'none'} />)}</div><p>{review.comment}</p><div><strong>{review.reviewerName}</strong><span>Verified purchase · {formatReviewDate(review.createdAt)}</span></div></article>)}{!summary.reviews.length && <p className="review-state">No approved reviews yet.</p>}</div>
    </>}
  </>
}