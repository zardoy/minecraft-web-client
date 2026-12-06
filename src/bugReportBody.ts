/**
 * Pure part of the in-game "Report Problem" flow: turns collected facts into the prefilled GitHub issue form link
 * (.github/ISSUE_TEMPLATE/bug_report.yml). Kept free of browser globals so it can be unit tested.
 */

export type BugReportInfo = {
  /** e.g. "0.5.2 (built 3 Dec 2026, 14:05 UTC, 2h ago)" */
  build: string
  website: string
  /** short human device line for the form's "Device and browser" field, e.g. "Windows, Chrome 131" */
  deviceLine: string
  userAgent: string
  gpu?: string
  /** everything else, in display order; undefined values are left out */
  facts: Array<[label: string, value: string | number | boolean | undefined]>
  /** most recent last */
  recentErrors: string[]
}

/** GitHub refuses (414) or cuts prefilled links that are too long, stay well under its ~8 KB limit */
export const MAX_URL_LENGTH = 7000
const MAX_ERROR_LENGTH = 300

export const formatDiagnostics = (info: BugReportInfo, errorsToInclude = info.recentErrors.length) => {
  const lines = [
    `Build: ${info.build}`,
    `Website: ${info.website}`,
    `User agent: ${info.userAgent}`,
    ...(info.gpu ? [`GPU: ${info.gpu}`] : []),
    ...info.facts.filter(([, value]) => value !== undefined && value !== '').map(([label, value]) => `${label}: ${value}`)
  ]
  const errors = errorsToInclude > 0 ? info.recentErrors.slice(-errorsToInclude) : []
  if (errors.length) {
    lines.push('', `Recent errors (${errors.length} of ${info.recentErrors.length}):`)
    for (const error of errors) {
      const oneLine = error.replaceAll(/\s+/g, ' ').trim()
      lines.push(`- ${oneLine.length > MAX_ERROR_LENGTH ? `${oneLine.slice(0, MAX_ERROR_LENGTH)}…` : oneLine}`)
    }
  }
  return lines.join('\n')
}

/** Link to the bug report form with the device and diagnostics fields filled in. The player still has to describe the problem (required field). */
export const buildBugReportUrl = (githubUrl: string, info: BugReportInfo) => {
  const base = `${githubUrl.replace(/\/$/, '')}/issues/new`
  const make = (errorsToInclude: number) => {
    const params = new URLSearchParams({
      template: 'bug_report.yml',
      title: '[Bug] ',
      device: info.deviceLine,
      diagnostics: formatDiagnostics(info, errorsToInclude)
    })
    return `${base}?${params.toString()}`
  }
  // drop the oldest errors first, they are the least useful part
  for (let errors = info.recentErrors.length; errors > 0; errors--) {
    const url = make(errors)
    if (url.length <= MAX_URL_LENGTH) return url
  }
  return make(0).slice(0, MAX_URL_LENGTH)
}

/** Plain text for the email option, same facts */
export const buildBugReportEmailBody = (info: BugReportInfo) => {
  return `What happened? (please describe the problem, what you did and what you expected)\n\n\n\n---\nDevice: ${info.deviceLine}\n${formatDiagnostics(info, 5)}`
}

/** "Windows, Chrome 131" from a user agent (best effort, only for the short device line, the full UA is in the diagnostics) */
export const describeUserAgent = (userAgent: string, platformHint?: string, model?: string) => {
  const ua = userAgent
  let os = platformHint || ''
  if (!os) {
    if (ua.includes('iPhone')) os = 'iPhone'
    else if (ua.includes('iPad') || (ua.includes('Macintosh') && ua.includes('Mobile'))) os = 'iPad'
    else if (ua.includes('Android')) os = 'Android'
    else if (ua.includes('CrOS')) os = 'Chrome OS'
    else if (ua.includes('Windows')) os = 'Windows'
    else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS'
    else if (ua.includes('Linux')) os = 'Linux'
  }
  const browserRules: Array<[RegExp, string]> = [
    [/Edg\/(\d+)/, 'Edge'],
    [/OPR\/(\d+)/, 'Opera'],
    [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
    [/YaBrowser\/(\d+)/, 'Yandex Browser'],
    [/Firefox\/(\d+)/, 'Firefox'],
    [/FxiOS\/(\d+)/, 'Firefox'],
    [/CriOS\/(\d+)/, 'Chrome'],
    [/Chrome\/(\d+)/, 'Chrome'],
    [/Version\/(\d+(?:\.\d+)?).*Safari/, 'Safari']
  ]
  let browser = ''
  for (const [regex, name] of browserRules) {
    const match = regex.exec(ua)
    if (match) {
      browser = `${name} ${match[1]}`
      break
    }
  }
  return [model ? `${os} (${model})` : os, browser].filter(Boolean).join(', ') || ua.slice(0, 80)
}

type KeybindingOverrides = Record<string, Record<string, { keys?: string[], gamepad?: string[] } | undefined> | undefined>

/** "none" or the changed binds, e.g. "general.jump keys=[KeyX]; general.forward gamepad=[]" (empty list = bind removed) */
export const formatKeybindingOverrides = (overrides: KeybindingOverrides | undefined, maxLength = 600) => {
  const changes: string[] = []
  for (const [group, commands] of Object.entries(overrides ?? {})) {
    for (const [command, override] of Object.entries(commands ?? {})) {
      if (!override) continue
      const parts = [
        override.keys ? `keys=[${override.keys.join(',')}]` : '',
        override.gamepad ? `gamepad=[${override.gamepad.join(',')}]` : ''
      ].filter(Boolean)
      if (parts.length) changes.push(`${group}.${command} ${parts.join(' ')}`)
    }
  }
  if (!changes.length) return 'none (defaults)'
  const text = `${changes.length} changed: ${changes.join('; ')}`
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}
