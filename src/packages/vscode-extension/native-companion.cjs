const { spawn } = require('node:child_process')
const path = require('node:path')
const { createInterface } = require('node:readline')

function createNativeCompanion(extensionPath) {
  let child
  let nextId = 0
  const pending = new Map()
  function stop(error = new Error('本机服务已关闭。')) {
    for (const job of pending.values()) {
      clearTimeout(job.timer)
      job.reject(error)
    }
    pending.clear()
    child?.stdin.end()
    child = undefined
  }
  function start() {
    if (child) {
      return child
    }
    if (process.platform !== 'win32') {
      throw new Error('此原生剪贴板服务目前仅支持 Windows。')
    }
    const processHandle = spawn(
      path.join(extensionPath, 'dist', 'windows', 'orca-native-host.exe'),
      [],
      {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1' }
      }
    )
    child = processHandle
    const fail = (error) => {
      if (child === processHandle) {
        stop(error)
      }
    }
    processHandle.stdin.on('error', () => fail(new Error('本机服务连接已中断。')))
    const lines = createInterface({ input: processHandle.stdout })
    lines.on('line', (line) => {
      let response
      try {
        response = JSON.parse(line)
      } catch {
        return
      }
      const job = pending.get(response.id)
      if (!job) {
        return
      }
      clearTimeout(job.timer)
      pending.delete(response.id)
      if (response.error) {
        job.reject(new Error(response.error))
      } else {
        job.resolve(response.value)
      }
    })
    processHandle.on('error', () => fail(new Error('无法启动 Orca 本机辅助服务。')))
    processHandle.on('exit', () => {
      lines.close()
      if (child === processHandle) {
        stop()
      }
    })
    return processHandle
  }
  return {
    request(method, value) {
      return new Promise((resolve, reject) => {
        const id = ++nextId
        let processHandle
        try {
          processHandle = start()
        } catch (error) {
          reject(error)
          return
        }
        const timer = setTimeout(() => {
          pending.delete(id)
          reject(new Error('本机操作超时。'))
        }, 15_000)
        pending.set(id, { resolve, reject, timer })
        processHandle.stdin.write(`${JSON.stringify({ id, method, value })}\n`, (error) => {
          if (error && child === processHandle) {
            stop(new Error('本机服务连接已中断。'))
          }
        })
      })
    },
    dispose: () => stop()
  }
}

module.exports = { createNativeCompanion }
