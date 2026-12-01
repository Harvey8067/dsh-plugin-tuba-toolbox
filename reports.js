import path from 'node:path'
import os from 'node:os'
import { mkdtemp, readFile, writeFile, unlink } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { executable } from './catalog.js'

const run = promisify(execFile)
const profiles = {
  battery: 'tools/其他工具/BatteryInfoView/BatteryInfoView.exe',
  bluescreen: 'tools/其他工具/bluescreenview/BlueScreenViewx64.exe',
  disk_read: 'tools/硬盘工具/CrystalDiskMark/CdmResource/DiskSpd/DiskSpd64L.exe',
}
function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe || bytes[1] === 0) return bytes.toString('utf16le').replace(/^\uFEFF/, '')
  try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes) }
  catch { return new TextDecoder('gbk').decode(bytes) }
}
export const inject = ['tools']
export function apply(ctx) {
  ctx.effect(() => ctx.tools.register({
    name: 'tuba_report', description: 'Run a local toolbox utility and return its report. battery reads battery information, bluescreen summarizes readable Windows minidumps, disk_read measures five seconds of sequential reads on the Windows temporary volume using a private 32 MiB file.',
    parameters: { type:'object', properties:{profile:{type:'string',enum:Object.keys(profiles)}}, required:['profile'], additionalProperties:false },
    timeoutMs: 100000,
    output: {schema:{type:'object'}, render: (_, value) => [{type:'text',text:JSON.stringify(value,null,2)}]},
    async execute({profile}, exec) {
      if (!Object.hasOwn(profiles,profile)) throw Error('未知诊断项目。')
      const program = await executable(profiles[profile])
      const dir = await mkdtemp(path.join(os.tmpdir(),'tuba-report-'))
      const report = path.join(dir,'report.txt')
      const options = {cwd:path.dirname(program),windowsHide:true,signal:exec.signal,timeout:90000,maxBuffer:4*1024*1024}
      let text
      if (profile === 'disk_read') {
        const target = path.join(dir,'sample.bin')
        try {
          await writeFile(target,Buffer.alloc(32*1024*1024,0xa5),{flag:'wx'})
          const args = ['-b1M','-d5','-W0','-o1','-t1','-w0','-S',target]
          let stdout, exitCode = 0
          try { ({stdout} = await run(program,args,options)) }
          catch (err) {
            if (!Number.isInteger(err.code) || err.killed || err.signal || err.stderr?.trim()) throw err
            stdout = err.stdout || ''
            exitCode = err.code
          }
          const stats = stdout.match(/Read IO[\s\S]*?total:\s*(\d+)\s*\|\s*(\d+)\s*\|\s*([\d.]+)/i)
          if (!stats || Number(stats[2]) <= 0 || !/Write IO[\s\S]*?total:\s*0\s*\|\s*0\s*\|/i.test(stdout)) throw Error(`磁盘读取报告不完整，退出码 ${exitCode}`)
          text = `顺序读取 ${stats[3]} MB/s，完成 ${stats[2]} 次读取，工具退出码 ${exitCode}\n\n${stdout}`
          await writeFile(report,text)
        } finally { await unlink(target).catch(e => { if(e.code !== 'ENOENT') throw e }) }
      } else {
        if (profile === 'bluescreen') {
          const ps = path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
          const command = '$ErrorActionPreference="Stop"; $argsText = \'/stext "\' + $env:TUBA_REPORT + \'"\'; $p = Start-Process -FilePath $env:TUBA_PROGRAM -ArgumentList $argsText -Verb RunAs -Wait -PassThru; exit $p.ExitCode'
          await run(ps,['-NoProfile','-NonInteractive','-Command',command],{...options,env:{...process.env,TUBA_PROGRAM:program,TUBA_REPORT:report}})
        } else {
          await run(program,['/stext',report],options)
        }
        text = decode(await readFile(report))
      }
      const preview = text.trim().slice(0,8000)
      return {profile,program:profiles[profile],report,status:preview ? 'completed' : 'no_data',preview:preview || '工具没有导出可读条目，请检查设备或转储访问权限。',truncated:text.trim().length>8000}
    }
  }))
  ctx.on('tools/pre-execute', async (exec,next) => {
    const decision = await next()
    if (decision.kind !== 'allow' || exec.name !== 'tuba_report') return decision
    return {kind:'ask',reason:`运行图吧诊断 ${exec.arguments.profile}`}
  })
}
