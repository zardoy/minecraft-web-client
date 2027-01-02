/**
 * Graphics check for bug reports: watches the WebGL calls of real frames and says whether the block draws (shader cubes, the
 * separate GPU path for full blocks) are issued, fail with a GL error, have their data on the GPU and put pixels on the screen,
 * the last one also with flat colors instead of textures, which tells a texture problem from a geometry one.
 * Made for "some blocks are invisible on my phone" reports, where nothing can be inspected remotely.
 */

/** enough for every cube draw of a frame, stops the check from stalling on a heavily split frame */
const MAX_CUBE_DRAWS = 64
const TIMEOUT_MS = 1500
/** u_debugMode of the cube shader: paint faces in flat colors before any texture is read */
const FACE_COLORS = 3
const WORD_ATTRIBUTES = ['a_w0', 'a_w1', 'a_w2', 'a_w3'] as const

const nextFrame = async () => new Promise<void>(resolve => {
  requestAnimationFrame(() => resolve())
  setTimeout(resolve, 200) // a background tab gets no animation frames
})

type CubeDraw = { instances: number, error: number, query: WebGLQuery | null }

export const runGraphicsCheck = async (): Promise<string[]> => {
  const { world } = (globalThis as any)
  const gl = world?.renderer?.getContext?.() as WebGL2RenderingContext | undefined
  if (!gl) return ['renderer not reachable (no world shown, or it runs off the main thread)']

  const extensions = ['WEBGL_multi_draw', 'WEBGL_draw_instanced_base_vertex_base_instance', 'WEBGL_multi_draw_instanced_base_vertex_base_instance']
  const lines = [
    `context lost: ${gl.isContextLost()}`,
    extensions.map(name => `${name}=${gl.getExtension(name) ? 'yes' : 'no'}`).join(' '),
    `max texture size: ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`
  ]

  const programs: any[] = world.renderer.info.programs ?? []
  const broken = programs.filter(p => !gl.getProgramParameter(p.program, gl.LINK_STATUS))
  lines.push(`shader programs: ${programs.length}, failed to link: ${broken.length}`)
  for (const p of broken.slice(0, 3)) lines.push(`  ${p.name}: ${String(gl.getProgramInfoLog(p.program)).slice(0, 300)}`)

  const manager = world.chunkMeshManager
  const buffers = manager?.getGlobalBufferStats?.()
  const drawn = manager?.getDrawnStats?.()
  if (buffers?.shaderFaces) lines.push(`cube buffer: ${buffers.shaderFaces.used}/${buffers.shaderFaces.capacity} faces`)
  if (drawn) lines.push(`queued for drawing: ${drawn.cubeFaces} cube faces, ${drawn.legacyOpaqueQuads + drawn.legacyBlendQuads} other quads`)

  const cubeAttributes = manager?.globalBlockBuffer?.mesh.geometry
  const cubeDraws: CubeDraw[] = []
  const problems = new Set<string>()
  const otherErrors = new Set<number>()
  let comparedWords = 0
  let differentWords = 0
  let uniforms: string | undefined

  const isCubeProgram = new Map<WebGLProgram, boolean>()
  const currentCubeProgram = () => {
    const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null
    if (!program) return null
    // the sun shadow pass draws the same buffer into a depth map (u_lightViewProj): nothing of it can reach the screen
    if (!isCubeProgram.has(program)) isCubeProgram.set(program, gl.getAttribLocation(program, 'a_w0') >= 0 && !gl.getUniformLocation(program, 'u_lightViewProj'))
    return isCubeProgram.get(program) ? program : null
  }

  // not u_sectionOriginRel: it is the player's position, which bug reports leave out on purpose
  const readUniforms = (program: WebGLProgram) => {
    const read = (name: string) => {
      const location = gl.getUniformLocation(program, name)
      return location ? gl.getUniform(program, location) : undefined
    }
    const values = ['u_originDelta', 'u_cameraOriginFrac', 'u_skyLevel', 'u_debugMode'].map(name => {
      const value = read(name)
      return `${name}=${value?.length ? `[${[...value].map(v => +v.toFixed(2)).join(',')}]` : value}`
    })
    const projection = read('projectionMatrix') as Float32Array | undefined
    values.push(`projection ${projection?.every(v => Number.isFinite(v)) ? 'ok' : 'NOT FINITE'}`)
    const unit = read('u_atlas') as number | undefined
    if (unit !== undefined) {
      const previous = gl.getParameter(gl.ACTIVE_TEXTURE)
      gl.activeTexture(gl.TEXTURE0 + unit)
      values.push(`atlas texture ${gl.getParameter(gl.TEXTURE_BINDING_2D) ? 'bound' : 'MISSING'}`)
      gl.activeTexture(previous)
    }
    return values.join(' ')
  }

  /** the vertex buffers of the draw: big enough for the instances asked for, and holding what the CPU thinks they hold */
  const inspectBuffers = (program: WebGLProgram, instances: number, baseInstance: number) => {
    const previousBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING)
    for (const name of WORD_ATTRIBUTES) {
      const location = gl.getAttribLocation(program, name)
      if (location < 0) continue // optimized away in depth-only passes
      const buffer = gl.getVertexAttrib(location, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING) as WebGLBuffer | null
      if (!gl.getVertexAttrib(location, gl.VERTEX_ATTRIB_ARRAY_ENABLED) || !buffer) {
        problems.add(`${name} has no vertex buffer`)
        continue
      }
      const offset = gl.getVertexAttribOffset(location, gl.VERTEX_ATTRIB_ARRAY_POINTER) + baseInstance * 4
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      const size = gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE) as number
      if (offset + instances * 4 > size) {
        problems.add(`${name} buffer too small: needs ${offset + instances * 4} bytes, has ${size}`)
        continue
      }
      const cpu = cubeAttributes?.getAttribute(name)?.array as Uint32Array | undefined
      if (!cpu) continue
      const onGpu = new Uint32Array(instances)
      gl.getBufferSubData(gl.ARRAY_BUFFER, offset, onGpu)
      const start = offset / 4
      comparedWords += instances
      for (let i = 0; i < instances; i++) if (onGpu[i] !== cpu[start + i]) differentWords++
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, previousBuffer)
  }

  /** watches the draw calls until a frame with cube draws has passed */
  const captureFrame = async () => {
    cubeDraws.length = 0
    comparedWords = 0
    differentWords = 0
    const restore: Array<() => void> = []
    /** `cubeSpans` returns the instance ranges of the call */
    const watch = (target: any, method: string, cubeSpans: (args: any[]) => Array<[instances: number, baseInstance: number]>) => {
      const original = target?.[method]
      if (typeof original !== 'function') return
      target[method] = function (...args: any[]) {
        for (let error = gl.getError(); error !== gl.NO_ERROR && !gl.isContextLost(); error = gl.getError()) otherErrors.add(error)
        const program = currentCubeProgram()
        if (!program || cubeDraws.length >= MAX_CUBE_DRAWS) {
          original.apply(target, args)
          const error = gl.getError()
          if (error !== gl.NO_ERROR) otherErrors.add(error)
          return
        }
        const spans = cubeSpans(args)
        uniforms ??= readUniforms(program)
        for (const [instances, baseInstance] of spans) inspectBuffers(program, instances, baseInstance)
        const query = gl.createQuery()
        if (query) gl.beginQuery(gl.ANY_SAMPLES_PASSED, query)
        original.apply(target, args)
        if (query) gl.endQuery(gl.ANY_SAMPLES_PASSED)
        cubeDraws.push({ instances: spans.reduce((sum, [instances]) => sum + instances, 0), error: gl.getError(), query })
      }
      restore.push(() => {
        delete target[method]
        if (target[method] !== original) target[method] = original
      })
    }

    const multi = gl.getExtension('WEBGL_multi_draw_instanced_base_vertex_base_instance')
    const single = gl.getExtension('WEBGL_draw_instanced_base_vertex_base_instance')
    try {
      watch(gl, 'drawArraysInstanced', args => [[args[3], 0]])
      watch(gl, 'drawArrays', () => [])
      watch(gl, 'drawElements', () => [])
      watch(gl, 'drawElementsInstanced', () => [])
      watch(gl.getExtension('WEBGL_multi_draw'), 'multiDrawElementsWEBGL', () => [])
      watch(single, 'drawArraysInstancedBaseInstanceWEBGL', args => [[args[3], args[4]]])
      watch(multi, 'multiDrawArraysInstancedBaseInstanceWEBGL', args => {
        // multiDrawArraysInstancedBaseInstance(mode, firsts, offset, counts, offset, instanceCounts, offset, baseInstances, offset, drawCount)
        const instanceCounts = args[5]
        const baseInstances = args[7]
        const drawCount = args[9] as number
        return Array.from({ length: drawCount }, (_, i) => [instanceCounts[args[6] + i], baseInstances[args[8] + i]])
      })
      const deadline = performance.now() + TIMEOUT_MS
      while (cubeDraws.length === 0 && performance.now() < deadline) await nextFrame()
      await nextFrame()
    } finally {
      for (const undo of restore) undo()
    }
  }

  // occlusion query results arrive a few frames later
  const countVisible = async () => {
    let visible = 0
    let unknown = 0
    const deadline = performance.now() + TIMEOUT_MS
    for (const { query } of cubeDraws) {
      if (!query) {
        unknown++
        continue
      }
      while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && performance.now() < deadline) await nextFrame()
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) unknown++
      else if (gl.getQueryParameter(query, gl.QUERY_RESULT)) visible++
      gl.deleteQuery(query)
    }
    return `${visible} of ${cubeDraws.length}${unknown ? ` (${unknown} unknown)` : ''}`
  }

  await captureFrame()
  const textured = [...cubeDraws]
  const visibleTextured = await countVisible()

  let visibleFlat: string | undefined
  const debugMode = manager?.cubeShaderMaterial?.uniforms.u_debugMode
  if (textured.length && debugMode) {
    const previous = debugMode.value
    debugMode.value = FACE_COLORS
    try {
      await captureFrame()
    } finally {
      debugMode.value = previous
    }
    visibleFlat = await countVisible()
  }

  lines.push(`cube draws seen: ${textured.length}, faces: ${textured.reduce((sum, d) => sum + d.instances, 0)}`)
  if (textured.length) {
    lines.push(`cube draws that reached the screen: ${visibleTextured}${visibleFlat ? `, with flat colors instead of textures: ${visibleFlat}` : ''}`)
    const errors = [...new Set(textured.map(d => d.error).filter(error => error !== gl.NO_ERROR))]
    lines.push(`GL errors on cube draws: ${errors.length ? errors.map(e => `0x${e.toString(16)}`).join(', ') : 'none'}`, `cube data on the GPU: ${differentWords ? `${differentWords} of ${comparedWords} words DIFFER from the CPU copy` : `matches (${comparedWords} words)`}`)
  }
  lines.push(`GL errors elsewhere: ${otherErrors.size ? [...otherErrors].map(e => `0x${e.toString(16)}`).join(', ') : 'none'}`)
  for (const problem of problems) lines.push(problem)
  if (uniforms) lines.push(uniforms)
  return lines
}
