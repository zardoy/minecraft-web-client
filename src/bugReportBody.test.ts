import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { MAX_URL_LENGTH, buildBugReportUrl, type BugReportInfo } from './bugReportBody'

const info = (overrides: Partial<BugReportInfo> = {}): BugReportInfo => ({
  build: '0.5.2',
  website: 'https://s.mcraft.fun/',
  deviceLine: 'Chrome OS, Chrome 131',
  userAgent: 'Mozilla/5.0',
  facts: [['Connection', 'wss://play.mcraft.fun']],
  recentErrors: [],
  ...overrides
})

describe('bug report link', () => {
  // GitHub ignores prefill params that don't match a field id, so renaming a field in the form silently empties the report
  it('prefills only fields that exist in the bug report form', () => {
    const url = new URL(buildBugReportUrl('https://github.com/a/b', info()))
    const templateName = url.searchParams.get('template')!
    const templatePath = path.join(__dirname, '../.github/ISSUE_TEMPLATE', templateName)
    expect(fs.existsSync(templatePath), `${templateName} is missing`).toBe(true)

    const form = parse(fs.readFileSync(templatePath, 'utf8')) as { body: Array<{ id?: string }> }
    const fieldIds = new Set(form.body.map(field => field.id).filter(Boolean))
    const prefilled = [...url.searchParams.keys()].filter(key => key !== 'template' && key !== 'title')
    expect(prefilled.length).toBeGreaterThan(0)
    for (const key of prefilled) expect(fieldIds, `"${key}" is not a field id in ${templateName}`).toContain(key)
  })

  // GitHub rejects longer prefilled links, the report button would just open an error page
  it('stays under the link length limit by dropping the oldest errors', () => {
    const recentErrors = Array.from({ length: 40 }, (_, i) => `Error ${i}: ${'x'.repeat(280)}`)
    const url = buildBugReportUrl('https://github.com/a/b', info({ recentErrors }))
    expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH)
    const diagnostics = new URL(url).searchParams.get('diagnostics')!
    expect(diagnostics).toContain('Error 39:')
    expect(diagnostics).not.toContain('Error 0:')
  })
})
