// Reduz os PNGs do protótipo de Neemias por média de blocos.
// O original é guardado em assets/raw/transparent e é sempre a fonte, então rodar de novo não degrada.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'

const root = 'src/experimental/NehemiahPrototype/assets'
const originals = `${root}/raw/transparent`
const limits = {
  'mission-background.png': 1280,
  'child-transparent.png': 512,
  'mascot-transparent.png': 512,
  'nehemiah-transparent.png': 512,
  'wall-3-transparent.png': 800,
}

function shrink(source, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height))
  const out = new PNG({ width: Math.round(source.width * scale), height: Math.round(source.height * scale) })
  for (let y = 0; y < out.height; y++) {
    const y0 = Math.floor((y * source.height) / out.height)
    const y1 = Math.floor(((y + 1) * source.height) / out.height)
    for (let x = 0; x < out.width; x++) {
      const x0 = Math.floor((x * source.width) / out.width)
      const x1 = Math.floor(((x + 1) * source.width) / out.width)
      const sum = [0, 0, 0, 0]
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * source.width + sx) * 4
          const alpha = source.data[i + 3]
          // cor ponderada pelo alfa, para não criar halo nas bordas transparentes
          for (let c = 0; c < 3; c++) sum[c] += source.data[i + c] * alpha
          sum[3] += alpha
        }
      }
      const o = (y * out.width + x) * 4
      for (let c = 0; c < 3; c++) out.data[o + c] = sum[3] ? Math.round(sum[c] / sum[3]) : 0
      out.data[o + 3] = Math.round(sum[3] / ((x1 - x0) * (y1 - y0)))
    }
  }
  return out
}

mkdirSync(originals, { recursive: true })
let total = 0
for (const [name, maxSide] of Object.entries(limits)) {
  const target = `${root}/transparent/${name}`
  const original = `${originals}/${name}`
  if (!existsSync(original)) copyFileSync(target, original)
  writeFileSync(target, PNG.sync.write(shrink(PNG.sync.read(readFileSync(original)), maxSide), { deflateLevel: 9 }))
  const { size } = statSync(target)
  total += size
  console.log(name, `${Math.round(size / 1024)} KB`)
}
console.log('total', `${(total / 1024 / 1024).toFixed(2)} MB`)
