import { catalog, executable } from './catalog.js'
import path from 'node:path'
import os from 'node:os'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const benchmark = 'tools/处理器工具/LinX/64-bit/linpack_xeon64.exe'
const output = { schema: { type: 'object' }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] }
const params = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })

export const inject = ['tools']
export function apply(ctx) {
  function register(name, description, parameters, execute, timeoutMs) {
    ctx.effect(() => ctx.tools.register({ name, description, parameters, execute, output, timeoutMs }))
  }
  register('tuba_list', 'Search local 图吧工具箱 by name or category. Returns executable IDs for tuba_open.', params({ query: { type: 'string' } }), async ({ query = '' }) => {
    const {root, ids} = await catalog()
    const matches = ids.filter(id => id.toLowerCase().includes(query.toLowerCase()))
    return {root, count: matches.length, ids: matches}
  })
  register('tuba_open', 'Open a listed toolbox program on the Windows desktop. Returns launch status and PID; GUI controls and results remain in that program.', params({ id: { type: 'string' } }, ['id']), async ({id}) => {
    const full = await executable(id)
    // ShellExecute handles programs whose manifest requires a Windows UAC prompt.
    const ps = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
    const command = '$ErrorActionPreference="Stop"; $p=Start-Process -FilePath $env:TUBA_PROGRAM -WorkingDirectory $env:TUBA_CWD -PassThru; $p.Id'
    const { stdout } = await run(ps, ['-NoProfile','-NonInteractive','-Command',command], {windowsHide: true, env: {...process.env, TUBA_PROGRAM: full, TUBA_CWD: path.dirname(full)}})
    return {id, status: 'launched', pid: Number(stdout.trim())}
  })
  let busy = false
  register('tuba_linpack', 'Run the toolbox LINPACK CPU arithmetic check with 8 threads and 8 trials. Returns pass count, output and report location.', params({}), async (_, exec) => {
    if (busy) throw Error('已有 LINPACK 快测正在运行。')
    busy = true
    try {
      const file = await executable(benchmark)
      const dir = await mkdtemp(path.join(os.tmpdir(), 'tuba-linpack-'))
      await writeFile(path.join(dir,'input.dat'), 'Intel LINPACK\r\nCPU check\r\n1\r\n6000\r\n6000\r\n8\r\n4\r\n')
      const {stdout, stderr} = await run(file, ['input.dat'], {cwd:dir, windowsHide:true, timeout:90000, signal:exec.signal, env:{...process.env, OMP_NUM_THREADS:'8', MKL_NUM_THREADS:'8'}})
      const report = path.join(dir,'result.txt')
      await writeFile(report, stdout + stderr)
      const passedTrials = (stdout.match(/\bpass\s*$/gim) || []).length
      return {passed: passedTrials === 8 && stdout.includes('Residual checks PASSED'), passedTrials, report, summary:stdout.trim().split('\n').slice(-9).join('\n')}
    } finally { busy = false }
  }, 100000)
  ctx.on('tools/pre-execute', async (exec,next) => {
    const decision = await next()
    if (decision.kind !== 'allow' || !['tuba_open','tuba_linpack'].includes(exec.name)) return decision
    return {kind:'ask', reason: exec.name === 'tuba_open' ? `打开图吧程序 ${exec.arguments.id}` : '运行图吧 LINPACK 八线程 CPU 快测'}
  })
}
