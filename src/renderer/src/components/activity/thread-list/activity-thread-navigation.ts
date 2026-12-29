export type ActivityThreadNavigationDirection = 'previous' | 'next'

export type ActivityThreadNavigationCursor = {
  paneKey: string | null
  previousKeys: readonly string[]
}

// Preserve the previous neighbors only while the selected row is filtered out.
export function rebaseActivityThreadNavigation(
  cursor: ActivityThreadNavigationCursor,
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>
): ActivityThreadNavigationCursor {
  if (cursor.paneKey === null || !after.has(cursor.paneKey)) {
    return cursor
  }
  if (before.size === after.size) {
    let unchanged = true
    for (const [key, status] of after) {
      if (before.get(key) !== status) {
        unchanged = false
        break
      }
    }
    if (unchanged) {
      return cursor
    }
  }
  return { paneKey: cursor.paneKey, previousKeys: Array.from(after.keys()) }
}

// A newly opened session can move to the top before the next keypress.
export function continueActivityThreadNavigation(
  paneKeys: readonly string[],
  cursor: ActivityThreadNavigationCursor,
  direction: ActivityThreadNavigationDirection
): ActivityThreadNavigationCursor | null {
  const previous = new Set(cursor.previousKeys)
  const order =
    !cursor.paneKey ||
    !paneKeys.includes(cursor.paneKey) ||
    paneKeys.some((key) => !previous.has(key))
      ? paneKeys
      : cursor.previousKeys
  const visible = new Set(paneKeys)
  const keys = order === paneKeys ? paneKeys : order.filter((key) => visible.has(key))
  const index = findActivityThreadNavigationIndex(keys, cursor, direction)
  if (index !== null) {
    return { paneKey: keys[index], previousKeys: keys }
  }
  if (keys.length === 1 && keys[0] !== cursor.paneKey) {
    return { paneKey: keys[0], previousKeys: keys }
  }
  return null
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
