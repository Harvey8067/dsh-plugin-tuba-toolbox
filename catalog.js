import path from 'node:path'
import { readdir, realpath } from 'node:fs/promises'
const base = 'C:\\图吧工具箱'
export async function catalog() {
  const versions = (await readdir(base, { withFileTypes: true })).filter(e => e.isDirectory() && /^图吧工具箱\d+$/.test(e.name)).map(e => e.name).sort((a,b) => b.localeCompare(a, 'zh', { numeric: true }))
  const root = versions.length ? path.join(base, versions[0]) : base
  const ids = []
  async function scan(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) await scan(full)
      else if (entry.isFile() && /\.exe$/i.test(entry.name)) ids.push(path.relative(root, full).split(path.sep).join('/'))
    }
  }
  await scan(path.join(root, 'tools'))
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isFile() && /^图吧工具箱.*\.exe$/i.test(entry.name)) ids.push(entry.name)
  }
  return {root, ids: ids.sort()}
}
export async function executable(id) {
  const { root, ids } = await catalog()
  if (!ids.includes(id)) throw Error('请使用 tuba_list 返回的完整工具 ID。')
  const full = await realpath(path.join(root, id))
  const rel = path.relative(await realpath(root), full)
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw Error('程序不在工具箱目录内。')
  return full
}

