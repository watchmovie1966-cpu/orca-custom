function processHost() {
  return require('./dist/process-host.cjs')
}

async function execute(program, args, options = {}) {
  const result = await processHost().runProcess({
    program,
    args,
    cwd: options.cwd,
    env: options.env,
    timeoutMs: options.timeout ?? null,
    maxOutputBytes: options.maxBuffer ?? 1024 * 1024,
    killOnOutputLimit: true
  })
  if (result.code !== 0 || result.timedOut || result.outputTruncated) {
    throw Object.assign(new Error(result.stderr || `Process failed: ${program}`), {
      code: result.code,
      stdout: result.stdout,
      stderr: result.stderr,
      timedOut: result.timedOut
    })
  }
  return result
}

function spawn(program, args, options = {}) {
  return processHost().spawnProcess({ program, args, ...options })
}

module.exports = { execute, spawn }
