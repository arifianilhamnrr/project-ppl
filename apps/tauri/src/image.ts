export interface EncodedPhoto {
  dataUrl: string
  base64: string
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Gagal membaca foto'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Format gambar tidak didukung'))
    img.src = src
  })
}

function renderScaledJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDim: number,
  quality: number,
): EncodedPhoto {
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight, 1))
  const width = Math.max(1, Math.round(srcWidth * scale))
  const height = Math.max(1, Math.round(srcHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas tidak tersedia untuk memproses foto')
  ctx.drawImage(source, 0, 0, width, height)
  const dataUrl = canvas.toDataURL('image/jpeg', quality)
  const base64 = dataUrl.split(',')[1] ?? ''
  if (!base64) throw new Error('Foto tidak valid')
  return { dataUrl, base64 }
}

export async function compressFileToJpeg(
  file: File,
  maxDim = 960,
  quality = 0.85,
): Promise<EncodedPhoto> {
  const rawUrl = await readAsDataUrl(file)
  try {
    const img = await loadImage(rawUrl)
    return renderScaledJpeg(
      img,
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      maxDim,
      quality,
    )
  } catch {
    const base64 = rawUrl.split(',')[1] ?? ''
    if (!base64) throw new Error('Foto tidak valid')
    return { dataUrl: rawUrl, base64 }
  }
}

export function captureVideoFrameToJpeg(
  video: HTMLVideoElement,
  maxDim = 1280,
  quality = 0.85,
): EncodedPhoto {
  const width = video.videoWidth
  const height = video.videoHeight
  if (!width || !height) {
    throw new Error('Kamera belum siap, tunggu sebentar lalu coba lagi')
  }
  return renderScaledJpeg(video, width, height, maxDim, quality)
}
