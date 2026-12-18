export function readVSCodeDropPaths(transfer: DataTransfer | null): string[] {
  if (!transfer) {
    return []
  }
  const paths: string[] = []
  for (const mime of ['CodeFiles', 'codefiles', 'text/uri-list', 'application/vnd.code.uri-list']) {
    const raw = transfer.getData(mime)
    if (!raw || raw.length > 256 * 1024) {
      continue
    }
    let entries: unknown[]
    try {
      const decoded: unknown = JSON.parse(raw)
      entries = Array.isArray(decoded) ? decoded : []
    } catch {
      entries = raw.split(/\r?\n/).filter((line) => line && !line.startsWith('#'))
    }
    for (const entry of entries) {
      if (typeof entry !== 'string') {
        continue
      }
      if (entry.startsWith('file:')) {
        try {
          const uri = new URL(entry)
          const decoded = decodeURIComponent(uri.pathname)
          paths.push(
            uri.hostname
              ? `//${uri.hostname}${decoded}`
              : /^\/[a-z]:\//i.test(decoded)
                ? decoded.slice(1)
                : decoded
          )
        } catch {}
      } else if (/^(?:[a-z]:[\\/]|\\\\|\/)/i.test(entry)) {
        paths.push(entry)
      }
    }
  }
  return [...new Set(paths)].slice(0, 256)
}
