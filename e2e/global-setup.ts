import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

export default async function globalSetup() {
  const server = spawn(process.execPath, [resolve(projectRoot, 'e2e/server.mjs')], {
    cwd: projectRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  await new Promise<void>((resolveReady, rejectReady) => {
    let output = ''
    let settled = false
    const finish = (callback: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      callback()
    }
    const timeout = setTimeout(() => {
      finish(() => rejectReady(new Error(`Le serveur E2E n'a pas démarré:\n${output}`)))
    }, 10_000)

    const onOutput = (chunk: Buffer) => {
      output += chunk.toString('utf8')
      if (output.includes('E2E server listening')) {
        finish(resolveReady)
      }
    }
    server.stdout.on('data', onOutput)
    server.stderr.on('data', onOutput)
    server.once('error', (error) => {
      finish(() => rejectReady(error))
    })
    server.once('exit', (code) => {
      finish(() => rejectReady(new Error(`Le serveur E2E s'est arrêté (code ${code}):\n${output}`)))
    })
  })

  return async () => {
    if (server.exitCode !== null) return
    await new Promise<void>((resolveStop) => {
      const timeout = setTimeout(() => {
        server.kill('SIGKILL')
        resolveStop()
      }, 2_000)
      server.once('exit', () => {
        clearTimeout(timeout)
        resolveStop()
      })
      server.kill('SIGTERM')
    })
  }
}
