import { parse, serialize } from 'parse5'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { access, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { join, resolve, relative, isAbsolute } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

const execute = promisify(execFile)
const tags = new Set(
  'html head body title style div span p br hr pre code blockquote h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table thead tbody tfoot tr th td caption colgroup col a img strong em b i u s del ins sub sup section article header footer main figure figcaption details summary'.split(
    ' '
  )
)
const attributes = new Set([
  'style',
  'class',
  'id',
  'title',
  'colspan',
  'rowspan',
  'align',
  'width',
  'height',
  'start',
  'type'
])
const diagramTags = new Set(
  'svg g path rect line polyline polygon circle ellipse text tspan defs clipPath mask marker linearGradient radialGradient stop use desc math mrow mi mn mo ms mtext mspace msup msub msubsup mfrac msqrt mroot munder mover munderover mtable mtr mtd mstyle mpadded mphantom menclose semantics annotation'.split(
    ' '
  )
)
const diagramAttributes = new Set(
  'viewBox d x y x1 x2 y1 y2 cx cy r rx ry dx dy points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray opacity text-anchor dominant-baseline font-family font-size font-weight preserveAspectRatio marker-start marker-mid marker-end markerWidth markerHeight markerUnits refX refY orient clip-path clipPathUnits mask maskUnits offset stop-color stop-opacity gradientUnits gradientTransform display mathvariant mathsize mathcolor mathbackground stretchy fence separator accent accentunder columnalign rowalign columnspacing rowspacing'.split(
    ' '
  )
)

export function sanitizePdfHtml(html) {
  if (typeof html !== 'string' || !html.trim() || Buffer.byteLength(html) > 32 * 1024 * 1024) {
    throw new Error('导出内容为空或过大。')
  }
  const document = parse(html)
  function clean(node) {
    if (node.attrs) {
      node.attrs = node.attrs.filter(
        (attribute) =>
          !attribute.namespace &&
          (attributes.has(attribute.name) ||
            (diagramTags.has(node.tagName) && diagramAttributes.has(attribute.name)) ||
            (node.tagName === 'use' &&
              attribute.name === 'href' &&
              /^#[\w.:-]+$/.test(attribute.value)) ||
            (node.tagName === 'img' &&
              attribute.name === 'src' &&
              /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z\d+/=\s]+$/i.test(
                attribute.value
              )))
      )
    }
    if (node.childNodes) {
      node.childNodes = node.childNodes.filter(
        (child) =>
          child.nodeName === '#text' ||
          child.nodeName === '#documentType' ||
          tags.has(child.tagName) ||
          diagramTags.has(child.tagName)
      )
      for (const child of node.childNodes) {
        clean(child)
      }
    }
  }
  clean(document)
  const csp =
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
  return serialize(document).replace(
    '<head>',
    `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}">`
  )
}

async function browserPath() {
  const candidates =
    process.platform === 'win32'
      ? [
          join(
            process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)',
            'Microsoft/Edge/Application/msedge.exe'
          ),
          join(
            process.env.PROGRAMFILES || 'C:\\Program Files',
            'Google/Chrome/Application/chrome.exe'
          )
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
          ]
        : [
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/google-chrome',
            '/usr/bin/microsoft-edge'
          ]
  for (const executable of candidates) {
    try {
      await access(executable)
      return executable
    } catch {}
  }
  throw new Error('导出 PDF 需要本机安装 Microsoft Edge 或 Chrome。')
}

export async function renderPdf(html) {
  const safeHtml = sanitizePdfHtml(html)
  const executable = await browserPath()
  const directory = await mkdtemp(join(tmpdir(), 'orca-vscode-pdf-'))
  try {
    const input = join(directory, 'document.html')
    const output = join(directory, 'document.pdf')
    await writeFile(input, safeHtml, 'utf8')
    await execute(
      executable,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-sync',
        '--disable-javascript',
        '--no-proxy-server',
        '--no-pdf-header-footer',
        '--virtual-time-budget=1000',
        `--user-data-dir=${join(directory, 'profile')}`,
        `--print-to-pdf=${output}`,
        pathToFileURL(input).href
      ],
      {
        windowsHide: true,
        timeout: 45_000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1' }
      }
    )
    const bytes = await readFile(output)
    if (bytes.subarray(0, 5).toString() !== '%PDF-') {
      throw new Error('未生成有效 PDF。')
    }
    return bytes
  } finally {
    const tempRelative = relative(resolve(tmpdir()), resolve(directory))
    if (
      tempRelative.startsWith('orca-vscode-pdf-') &&
      !isAbsolute(tempRelative) &&
      !tempRelative.includes('..')
    ) {
      await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(
        () => {}
      )
    }
  }
}
