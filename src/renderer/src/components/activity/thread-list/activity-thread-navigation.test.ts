import { describe, expect, it } from 'vitest'
import {
  findActivityThreadNavigationIndex,
  type ActivityThreadNavigationCursor
} from './activity-thread-navigation'

describe('activity thread navigation cursor', () => {
  it('visits every row beyond one viewport and stops at the end without wrapping', () => {
    const keys = Array.from({ length: 80 }, (_, index) => `session-${index}`)
    let cursor: ActivityThreadNavigationCursor = { paneKey: null, previousKeys: [] }
    const visited: string[] = []
    for (const key of keys) {
      const index = findActivityThreadNavigationIndex(keys, cursor, 'next')
      expect(index).toBe(visited.length)
      visited.push(keys[index!])
      cursor = { paneKey: key, previousKeys: keys }
    }
    expect(visited).toEqual(keys)
    expect(findActivityThreadNavigationIndex(keys, cursor, 'next')).toBeNull()
  })

  it('continues after the previous position when opening a row removes it from the filter', () => {
    const keys = Array.from({ length: 80 }, (_, index) => `session-${index}`)
    let visible = keys
    let cursor: ActivityThreadNavigationCursor = { paneKey: keys[19], previousKeys: keys }
    for (const key of keys.slice(20)) {
      const index = findActivityThreadNavigationIndex(visible, cursor, 'next')
      expect(index === null ? null : visible[index]).toBe(key)
      cursor = { paneKey: key, previousKeys: visible }
      visible = visible.filter((candidate) => candidate !== key)
    }
    expect(visible).toEqual(keys.slice(0, 20))
    expect(findActivityThreadNavigationIndex(visible, cursor, 'next')).toBeNull()
  })

  it('finds the next surviving neighbor in either direction after several rows disappear', () => {
    const cursor = { paneKey: 'c', previousKeys: ['a', 'b', 'c', 'd', 'e', 'f'] }
    expect(findActivityThreadNavigationIndex(['a', 'b', 'f'], cursor, 'next')).toBe(2)
    expect(findActivityThreadNavigationIndex(['a', 'f'], cursor, 'previous')).toBe(0)
    expect(findActivityThreadNavigationIndex(['a', 'b'], cursor, 'next')).toBeNull()
    expect(findActivityThreadNavigationIndex(['d', 'e'], cursor, 'previous')).toBeNull()
    expect(findActivityThreadNavigationIndex([], cursor, 'next')).toBeNull()
  })

  it('uses the current visible order while the current row is still present', () => {
    const cursor = { paneKey: 'b', previousKeys: ['a', 'b', 'c'] }
    expect(findActivityThreadNavigationIndex(['c', 'b', 'a'], cursor, 'next')).toBe(2)
    expect(findActivityThreadNavigationIndex(['c', 'b', 'a'], cursor, 'previous')).toBe(0)
  })
})
