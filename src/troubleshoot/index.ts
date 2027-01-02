/**
 * "Copy log" of the Report Problem menu: the bug report facts, a graphics check and the recent console messages as one text,
 * for players who have no developer console to look into.
 */
import { collectBugReportInfo } from '../bugReport'
import { formatDiagnostics } from '../bugReportBody'
import { showNotification } from '../react/NotificationProvider'
import { showOptionsModal } from '../react/SelectOption'
import { getRecentConsole } from './consoleLog'
import { runGraphicsCheck } from './graphicsCheck'

const buildLog = async () => {
  const graphics = await runGraphicsCheck().catch(error => [`graphics check failed: ${error}`])
  const messages = getRecentConsole()
  return [
    formatDiagnostics(collectBugReportInfo()),
    '',
    'Graphics check:',
    ...graphics.map(line => `- ${line}`),
    ...(messages.length ? ['', 'Console warnings and errors:', ...messages.map(line => `- ${line}`)] : [])
  ].join('\n')
}

const downloadText = (text: string) => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  link.download = 'client-log.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

export const copyLog = async () => {
  const log = buildLog()
  const copied = () => showNotification('Log copied', 'Paste it into your bug report or message')
  try {
    // Safari only allows the clipboard inside the tap, so hand it the promise instead of awaiting the log first
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': log.then(text => new Blob([text], { type: 'text/plain' })) })])
    copied()
  } catch {
    const text = await log
    // the tap is too old by now or ClipboardItem is missing: ask for another one
    if (!await showOptionsModal('Log is ready', ['Copy'])) return
    try {
      await navigator.clipboard.writeText(text)
      copied()
    } catch {
      downloadText(text) // no clipboard at all (http page)
    }
  }
}
