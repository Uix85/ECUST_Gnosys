import { readdir, readFile } from 'node:fs/promises'
import { isBuiltin } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const layers = {
  app: ['pages', 'shared'],
  pages: ['widgets', 'features', 'entities', 'shared'],
  widgets: ['features', 'entities', 'shared'],
  features: ['entities', 'shared'],
  entities: [],
  shared: [],
}
const errors = []

async function* files(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else if (/\.(ts|vue)$/.test(entry.name)) yield path
  }
}

function specifiers(code, filename) {
  const parsed = ts.createSourceFile(filename + '.ts', code, ts.ScriptTarget.Latest, true)
  const result = []
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      result.push(node.moduleSpecifier.text)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const argument = node.arguments[0]
      if (argument && ts.isStringLiteralLike(argument)) result.push(argument.text)
      else errors.push(`${relative(src, filename)}: dynamic imports must use a literal path`)
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed)
  return result
}

for await (const file of files(src)) {
  const name = relative(src, file)
  const [from, feature] = name.split(sep)
  const source = await readFile(file, 'utf8')
  const sfc = file.endsWith('.vue') ? parse(source, { filename: file }).descriptor : undefined
  const scripts = sfc ? [sfc.script?.content ?? '', sfc.scriptSetup?.content ?? ''] : [source]
  for (const spec of scripts.flatMap(code => specifiers(code, file))) {
    const report = detail => errors.push(`${name}: ${spec} (${detail})`)
    if (isBuiltin(spec) || /^electron(?:\/|$)/.test(spec)) {
      report('desktop and Node APIs are outside the renderer')
      continue
    }
    if (!spec.startsWith('.')) {
      if (isAbsolute(spec) || spec.startsWith('@/') || spec.startsWith('~/')) report('use checked relative paths inside src')
      if (from === 'entities') report('entities must be independent of runtime packages')
      continue
    }
    const path = resolve(dirname(file), spec)
    const rel = relative(src, path)
    const [to, targetFeature, leaf, ...extra] = rel.split(sep)
    if (!(to in layers)) {
      report('target is outside the frontend source layers')
      continue
    }
    if (from === to) {
      if (from === 'features' && feature !== targetFeature) report('features coordinate through their parent')
      continue
    }
    if (!layers[from]?.includes(to)) report('reverse layer dependency')
    if (to === 'features' && (extra.length || (leaf && leaf !== 'index' && leaf !== 'index.ts'))) {
      report('use the feature public entry')
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log('Frontend import boundaries OK')
}
