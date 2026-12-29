import { describe, expect, it } from 'vitest'
import {
  continueActivityThreadNavigation,
  findActivityThreadNavigationIndex,
  rebaseActivityThreadNavigation,
  type ActivityThreadNavigationCursor
} from './activity-thread-navigation'

describe('activity thread navigation cursor', () => {
  it('moves relative to the displayed row after a status change, even if the same keys remain', () => {
    const before = new Map([
      ['a', 'working'],
      ['b', 'working'],
      ['c', 'working'],
      ['d', 'done']
    ])
    const after = new Map([
      ['a', 'working'],
      ['c', 'working'],
      ['b', 'done'],
      ['d', 'done']
    ])
    const cursor = { paneKey: 'b', previousKeys: [...before.keys()] }
    const moved = rebaseActivityThreadNavigation(cursor, before, after)
    expect(continueActivityThreadNavigation([...after.keys()], moved, 'next')?.paneKey).toBe('d')
    expect(continueActivityThreadNavigation([...after.keys()], moved, 'previous')?.paneKey).toBe(
      'c'
    )
    const neighbor = rebaseActivityThreadNavigation({ ...cursor, paneKey: 'a' }, before, after)
    expect(continueActivityThreadNavigation([...after.keys()], neighbor, 'next')?.paneKey).toBe('c')
  })

  it('crosses a moving list once even when each opened session jumps to the front', () => {
    let keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    let cursor: ActivityThreadNavigationCursor = { paneKey: 'a', previousKeys: keys }
    for (const expected of ['b', 'c', 'd', 'e', 'f', 'g']) {
      const next = continueActivityThreadNavigation(keys, cursor, 'next')
      expect(next?.paneKey).toBe(expected)
      cursor = next!
      const before = new Map(keys.map((key) => [key, 'done']))
      keys = [expected, ...keys.filter((key) => key !== expected)]
      cursor = rebaseActivityThreadNavigation(
        cursor,
        before,
        new Map(keys.map((key) => [key, 'done']))
      )
    }
    expect(continueActivityThreadNavigation(keys, cursor, 'next')).toBeNull()
    expect(continueActivityThreadNavigation(keys, cursor, 'previous')?.paneKey).toBe('f')
  })

  it('reaches the only remaining session once after its neighbor finishes', () => {
    const next = continueActivityThreadNavigation(
      ['a'],
      { paneKey: 'b', previousKeys: ['a', 'b'] },
      'next'
    )
    expect(next?.paneKey).toBe('a')
    expect(continueActivityThreadNavigation(['a'], next!, 'next')).toBeNull()
  })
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
