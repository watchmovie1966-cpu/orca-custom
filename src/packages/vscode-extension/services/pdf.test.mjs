import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sanitizePdfHtml } from './pdf.mjs'

test('PDF export preserves document text while blocking active content and external file/network resources', () => {
  const html = sanitizePdfHtml(
    '<!doctype html><html><head><base href="file:///C:/"><meta http-equiv="refresh" content="0;url=https://example.invalid"><style>p{color:red;background:url(https://example.invalid/a)}</style></head><body><h1>中文文档</h1><p>kept</p><script>fetch("https://example.invalid")</script><iframe src="file:///C:/secret"></iframe><img src="file:///C:/secret" onerror="alert(1)"><img src="https://example.invalid/image"><a href="https://example.invalid">link</a><form action="https://example.invalid"><input></form></body></html>'
  )
  assert.match(html, /<h1>中文文档<\/h1><p>kept<\/p>/)
  assert.match(html, /default-src 'none'; script-src 'none'/)
  assert.match(html, /img-src data:/)
  assert.doesNotMatch(
    html,
    /<(?:script|iframe|base|form|input)\b|http-equiv="refresh"|onerror=|src="(?:file:|https:)|href=/i
  )
  assert.throws(() => sanitizePdfHtml(''))
})

test('PDF diagrams retain static geometry and math without active SVG or external references', () => {
  const html = sanitizePdfHtml(
    '<svg viewBox="0 0 100 100" onload="alert(1)"><defs><path id="shape" d="M0 0L10 10"></path></defs><use href="#shape"></use><use href="https://example.invalid/a.svg#shape"></use><script>alert(1)</script><foreignObject><iframe src="file:///C:/secret"></iframe></foreignObject><animate attributeName="href" values="https://example.invalid"></animate></svg><math><mfrac><mi>x</mi><mn>2</mn></mfrac></math>'
  )
  assert.match(html, /viewBox="0 0 100 100"/)
  assert.match(html, /<use href="#shape"><\/use>/)
  assert.match(html, /<mfrac><mi>x<\/mi><mn>2<\/mn><\/mfrac>/)
  assert.doesNotMatch(html, /onload|<script|<foreignObject|<iframe|<animate|https:|file:/i)
})
