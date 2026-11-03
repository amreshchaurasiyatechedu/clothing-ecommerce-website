export function categorySlug(category) {
  if (typeof category !== 'string') return ''
  return category.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function categoryValue(category) {
  return category?.slug || categorySlug(category?.name)
}
