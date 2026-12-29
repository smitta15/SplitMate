export function descriptionSimilarity(a, b) {
  const left = new Set(String(a).toLowerCase().match(/[a-z0-9]+/g) || [])
  const right = new Set(String(b).toLowerCase().match(/[a-z0-9]+/g) || [])
  if (!left.size || !right.size) return 0
  const intersection = [...left].filter(x => right.has(x)).length
  return intersection / (left.size + right.size - intersection)
}

export function isPossibleDuplicate(existing, candidate, now = new Date()) {
  if (existing.paidBy !== candidate.paidBy) return false
  const tolerance = Math.max(100, Math.round(candidate.amountInMinorUnits * 0.02))
  if (Math.abs(existing.amountInMinorUnits - candidate.amountInMinorUnits) > tolerance) return false
  const candidateDate = candidate.date ? new Date(candidate.date) : now
  const existingDate = existing.date || existing.createdAt
  if (Math.abs(new Date(existingDate) - candidateDate) > 24 * 60 * 60 * 1000) return false
  return descriptionSimilarity(existing.description, candidate.description) >= 0.5
}
