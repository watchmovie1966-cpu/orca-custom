import ts from 'typescript-api'

// VS Code permits blob/data workers, not direct extension resource URLs.
export function vscodeWorkers() {
  return {
    name: 'orca-vscode-inline-workers',
    enforce: 'pre',
    transform(code, id) {
      if (
        /[?&]worker(?:&|$)/.test(id) &&
        /[?&]inline(?:&|$)/.test(id) &&
        code.includes('const jsContent = ')
      ) {
        return {
          code: code.replace(
            'const jsContent = ',
            'const jsContent = "globalThis.__ORCA_VSCODE_ASSET_BASE__ = " + JSON.stringify(new URL("../", import.meta.url).href) + ";\\n" + '
          ),
          map: null
        }
      }
      if (
        id.includes('?') ||
        !/\.[cm]?[jt]sx?$/.test(id) ||
        !/(?:new\s+Worker\s*\(|\?worker)/.test(code)
      ) {
        return
      }
      const source = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true)
      const replacements = []
      const imports = []
      const visit = (node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
          const specifier = node.moduleSpecifier.text
          if (specifier.includes('?worker') && !/[?&](?:inline|url)\b/.test(specifier)) {
            replacements.push([
              node.moduleSpecifier.getStart(source),
              node.moduleSpecifier.end,
              JSON.stringify(`${specifier}&inline`)
            ])
          }
        }
        if (
          ts.isNewExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === 'Worker'
        ) {
          const [url, ...options] = node.arguments ?? []
          if (
            url &&
            ts.isNewExpression(url) &&
            ts.isIdentifier(url.expression) &&
            url.expression.text === 'URL'
          ) {
            const [file, base] = url.arguments ?? []
            if (file && ts.isStringLiteral(file) && base?.getText(source) === 'import.meta.url') {
              const name = `__orcaVSCodeWorker${imports.length}`
              const workerPath =
                file.text.startsWith('.') || file.text.startsWith('/')
                  ? file.text
                  : `./${file.text}`
              imports.push(`import ${name} from ${JSON.stringify(`${workerPath}?worker&inline`)};`)
              replacements.push([
                node.getStart(source),
                node.end,
                `new ${name}(${options.map((option) => option.getText(source)).join(', ')})`
              ])
              return
            }
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(source)
      if (!replacements.length) {
        return
      }
      for (const [start, end, text] of replacements.sort((a, b) => b[0] - a[0])) {
        code = code.slice(0, start) + text + code.slice(end)
      }
      return { code: `${imports.join('\n')}\n${code}`, map: null }
    }
  }
}
