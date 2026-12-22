// The glyphs available on a basemap vary by style. A small local sprite
// keeps the heading and outline readable on all three maps.
export function planeCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const shape = new Path2D('M32 4Q36 4 36 14L36 24L58 37V43L36 36L35 50L43 56V60L32 57L21 60V56L29 50L28 36L6 43V37L28 24L28 14Q28 4 32 4Z')
  ctx.lineWidth = 5
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(shape)
  ctx.fillStyle = '#0055ff'
  ctx.fill(shape)
  return canvas
}

export function planeIcon() {
  const canvas = planeCanvas()
  return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
}
