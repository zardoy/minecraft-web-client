import { describe, expect, it } from 'vitest'
import { MAX_URL_LENGTH, buildBugReportUrl, describeUserAgent, formatDiagnostics, formatKeybindingOverrides, type BugReportInfo } from './bugReportBody'

const CHROMEBOOK_UA = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'

const info = (overrides: Partial<BugReportInfo> = {}): BugReportInfo => ({
  build: '0.5.2 built 2026-12-03 14:05 UTC, 2h ago',
  website: 'https://s.mcraft.fun/',
  deviceLine: 'Chrome OS, Chrome 131',
  userAgent: CHROMEBOOK_UA,
  gpu: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 600)',
  facts: [['Connection', 'wss://play.mcraft.fun'], ['Proxy', undefined], ['Frame rate', '14 avg']],
  recentErrors: [],
  ...overrides
})

describe('bug report', () => {
  it('opens the bug form with device and diagnostics prefilled, description left to the player', () => {
    const url = new URL(buildBugReportUrl('https://github.com/zardoy/minecraft-web-client/', info()))
    expect(url.pathname).toBe('/zardoy/minecraft-web-client/issues/new')
    expect(url.searchParams.get('template')).toBe('bug_report.yml')
    expect(url.searchParams.get('device')).toBe('Chrome OS, Chrome 131')
    expect(url.searchParams.get('what-happened')).toBeNull()
    const diagnostics = url.searchParams.get('diagnostics')!
    expect(diagnostics).toContain('GPU: ANGLE (Intel')
    expect(diagnostics).toContain('Frame rate: 14 avg')
    expect(diagnostics).not.toContain('Proxy') // undefined facts are left out
  })

  it('drops the oldest errors to stay under the link length limit', () => {
    const recentErrors = Array.from({ length: 40 }, (_, i) => `[12:00:${i}] Error ${i}: ${'x'.repeat(280)}`)
    const url = buildBugReportUrl('https://github.com/a/b', info({ recentErrors }))
    expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH)
    const diagnostics = new URL(url).searchParams.get('diagnostics')!
    expect(diagnostics).toContain('Error 39:')
    expect(diagnostics).not.toContain('Error 0:')
  })

  it('keeps errors on one line and cuts long ones', () => {
    const text = formatDiagnostics(info({ recentErrors: [`TypeError: a\n    at foo\n${'y'.repeat(500)}`] }))
    const errorLine = text.split('\n').find(line => line.startsWith('- TypeError'))!
    expect(errorLine).toContain('TypeError: a at foo')
    expect(errorLine.endsWith('…')).toBe(true)
  })

  it('describes common user agents', () => {
    expect(describeUserAgent(CHROMEBOOK_UA)).toBe('Chrome OS, Chrome 131')
    expect(describeUserAgent(IPHONE_UA)).toBe('iPhone, Safari 18.1')
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'Windows')).toBe('Windows, Edge 131')
    expect(describeUserAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Android', 'SM-A515F')).toBe('Android (SM-A515F), Chrome 131')
  })
})

describe('keybinding overrides', () => {
  it('says when nothing was changed', () => {
    expect(formatKeybindingOverrides(undefined)).toBe('none (defaults)')
    expect(formatKeybindingOverrides({ general: {} })).toBe('none (defaults)')
  })

  it('lists changed and removed binds', () => {
    expect(formatKeybindingOverrides({ general: { jump: { keys: ['KeyX'] }, forward: { gamepad: [] } }, custom: { warp: { keys: ['KeyH'], gamepad: ['A'] } } }))
      .toBe('3 changed: general.jump keys=[KeyX]; general.forward gamepad=[]; custom.warp keys=[KeyH] gamepad=[A]')
  })

  it('cuts very long lists', () => {
    const general = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`command${i}`, { keys: [`Key${i}`] }]))
    expect(formatKeybindingOverrides({ general }, 100)).toHaveLength(101)
  })
})
