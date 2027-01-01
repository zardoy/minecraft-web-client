// Types for the renderer's WebGPU imports. "moduleResolution": "Node" does not read package exports, so 'three/webgpu' and 'three/tsl'
// have no types otherwise. Declared here and not as tsconfig paths: rsbuild resolves paths too and would bundle the .d.ts files.
declare module 'three/webgpu' {
  export * from 'three/build/three.webgpu.js'
}
declare module 'three/tsl' {
  export * from 'three/build/three.tsl.js'
}
