// 职责：静态检查前端各层的允许依赖与功能入口边界。
import { readdir, readFile } from 'node:fs/promises'  // 注：引入此文件依赖的模块 node:fs/promises
import { isBuiltin } from 'node:module'  // 注：引入此文件依赖的模块 node:module
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'  // 注：引入此文件依赖的模块 node:path
import { fileURLToPath } from 'node:url'  // 注：引入此文件依赖的模块 node:url
import ts from 'typescript'  // 注：引入此文件依赖的模块 typescript
import { parse } from 'vue/compiler-sfc'  // 注：引入此文件依赖的模块 vue/compiler-sfc

const src = fileURLToPath(new URL('../src/', import.meta.url))  // 注：初始化「src」
const layers = {  // 注：初始化「layers」
  app: ['pages', 'shared'],  // 注：提供字段「应用」
  pages: ['widgets', 'features', 'entities', 'shared'],  // 注：提供字段「pages」
  widgets: ['features', 'entities', 'shared'],  // 注：提供字段「widgets」
  features: ['entities', 'shared'],  // 注：提供字段「features」
  entities: [],  // 注：提供字段「entities」
  shared: [],  // 注：提供字段「shared」
}  // 注：结束当前语法块、列表或调用
const errors = []  // 注：初始化「errors」

async function* files(directory) {  // 注：将「async」传入当前表达式
  for (const entry of await readdir(directory, { withFileTypes: true })) {  // 注：依次处理集合中的条目
    const path = join(directory, entry.name)  // 注：初始化「路径」
    if (entry.isDirectory()) yield* files(path)  // 注：依据此条件决定是否执行相关操作
    else if (/\.(ts|vue)$/.test(entry.name)) yield path  // 注：进入前述条件未满足时的分支
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function specifiers(code, filename) {  // 注：声明负责specifiers的函数
  const parsed = ts.createSourceFile(filename + '.ts', code, ts.ScriptTarget.Latest, true)  // 注：初始化「parsed」
  const result = []  // 注：初始化「结果」
  function visit(node) {  // 注：声明负责访问的函数
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {  // 注：依据此条件决定是否执行相关操作
      result.push(node.moduleSpecifier.text)  // 注：调用 result.push 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {  // 注：依据此条件决定是否执行相关操作
      const argument = node.arguments[0]  // 注：初始化「argument」
      if (argument && ts.isStringLiteralLike(argument)) result.push(argument.text)  // 注：依据此条件决定是否执行相关操作
      else errors.push(`${relative(src, filename)}: dynamic imports must use a literal path`)  // 注：进入前述条件未满足时的分支
    }  // 注：结束当前语法块、列表或调用
    ts.forEachChild(node, visit)  // 注：调用 ts.forEachChild 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
  visit(parsed)  // 注：调用 visit 处理当前步骤
  return result  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

for await (const file of files(src)) {  // 注：依次处理集合中的条目
  const name = relative(src, file)  // 注：初始化「名称」
  const [from, feature] = name.split(sep)  // 注：按顺序接收并解包返回结果
  const source = await readFile(file, 'utf8')  // 注：等待「原文来源」的异步结果
  const sfc = file.endsWith('.vue') ? parse(source, { filename: file }).descriptor : undefined  // 注：初始化「sfc」
  const scripts = sfc ? [sfc.script?.content ?? '', sfc.scriptSetup?.content ?? ''] : [source]  // 注：初始化「scripts」
  for (const spec of scripts.flatMap(code => specifiers(code, file))) {  // 注：依次处理集合中的条目
    const report = detail => errors.push(`${name}: ${spec} (${detail})`)  // 注：初始化「report」
    if (isBuiltin(spec) || /^electron(?:\/|$)/.test(spec)) {  // 注：依据此条件决定是否执行相关操作
      report('desktop and Node APIs are outside the renderer')  // 注：调用 report 处理当前步骤
      continue  // 注：跳过当前条目，继续检查后续条目
    }  // 注：结束当前语法块、列表或调用
    if (!spec.startsWith('.')) {  // 注：依据此条件决定是否执行相关操作
      if (isAbsolute(spec) || spec.startsWith('@/') || spec.startsWith('~/')) report('use checked relative paths inside src')  // 注：依据此条件决定是否执行相关操作
      if (from === 'entities') report('entities must be independent of runtime packages')  // 注：依据此条件决定是否执行相关操作
      continue  // 注：跳过当前条目，继续检查后续条目
    }  // 注：结束当前语法块、列表或调用
    const path = resolve(dirname(file), spec)  // 注：初始化「路径」
    const rel = relative(src, path)  // 注：初始化「rel」
    const [to, targetFeature, leaf, ...extra] = rel.split(sep)  // 注：按顺序接收并解包返回结果
    if (!(to in layers)) {  // 注：依据此条件决定是否执行相关操作
      report('target is outside the frontend source layers')  // 注：调用 report 处理当前步骤
      continue  // 注：跳过当前条目，继续检查后续条目
    }  // 注：结束当前语法块、列表或调用
    if (from === to) {  // 注：依据此条件决定是否执行相关操作
      if (from === 'features' && feature !== targetFeature) report('features coordinate through their parent')  // 注：依据此条件决定是否执行相关操作
      continue  // 注：跳过当前条目，继续检查后续条目
    }  // 注：结束当前语法块、列表或调用
    if (!layers[from]?.includes(to)) report('reverse layer dependency')  // 注：依据此条件决定是否执行相关操作
    if (to === 'features' && (extra.length || (leaf && leaf !== 'index' && leaf !== 'index.ts'))) {  // 注：依据此条件决定是否执行相关操作
      report('use the feature public entry')  // 注：调用 report 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

if (errors.length) {  // 注：依据此条件决定是否执行相关操作
  console.error(errors.join('\n'))  // 注：调用 console.error 处理当前步骤
  process.exitCode = 1  // 注：更新「process.exitCode」
} else {  // 注：进入上述条件不满足时的分支
  console.log('Frontend import boundaries OK')  // 注：调用 console.log 处理当前步骤
}  // 注：结束当前语法块、列表或调用
