export type ActivityThreadNavigationDirection = 'previous' | 'next'

export type ActivityThreadNavigationCursor = {
  paneKey: string | null
  previousKeys: readonly string[]
}

export function findActivityThreadNavigationIndex(
  paneKeys: readonly string[],
  cursor: ActivityThreadNavigationCursor,
  direction: ActivityThreadNavigationDirection
): number | null {
  if (!paneKeys.length) {
    return null
  }
  const offset = direction === 'previous' ? -1 : 1
  const current = cursor.paneKey === null ? -1 : paneKeys.indexOf(cursor.paneKey)
  if (current !== -1) {
    const next = current + offset
    return next >= 0 && next < paneKeys.length ? next : null
  }
  if (!cursor.previousKeys.length) {
    return direction === 'previous' ? paneKeys.length - 1 : 0
  }
  const previous = cursor.previousKeys.indexOf(cursor.paneKey ?? '')
  if (previous === -1) {
    return null
  }
  const visibleIndexes = new Map(paneKeys.map((paneKey, index) => [paneKey, index]))
  for (
    let index = previous + offset;
    index >= 0 && index < cursor.previousKeys.length;
    index += offset
  ) {
    const next = visibleIndexes.get(cursor.previousKeys[index])
    if (next !== undefined) {
      return next
    }
  }
  return null
}
