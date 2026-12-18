import { accepts, mediaIssue, metaPolicy, videoLimits, type Format, type Media } from './contracts.ts'

type Box = { type: string; start: number; body: number; end: number }
const fourCC = (data: Uint8Array, i: number) => String.fromCharCode(...data.subarray(i, i + 4))
const read = (file: Blob, from: number, to: number) => file.slice(from, to).arrayBuffer()

async function checkJpeg(file: Blob) {
  const start = new Uint8Array(await read(file, 0, 3))
  if (start[0] !== 255 || start[1] !== 216 || start[2] !== 255) throw new Error('The file does not contain a JPEG image.')
  for (let offset = 2, segments = 0; offset + 2 <= file.size && segments < 256; segments++) {
    const view = new DataView(await read(file, offset, Math.min(file.size, offset + 4)))
    const marker = view.getUint16(0)
    if (marker === 0xffff) { offset++; continue }
    if (marker === 0xffda) return
    if (marker < 0xffc0 || marker === 0xffd9 || view.byteLength < 4) break
    const length = view.getUint16(2)
    if (length < 2 || offset + 2 + length > file.size) break
    if (marker === 0xffe2 || marker === 0xffe3) {
      const signature = new Uint8Array(await read(file, offset + 4, offset + 4 + Math.min(8, length - 2)))
      if (marker === 0xffe2 && fourCC(signature, 0) === 'MPF\0' ||
          marker === 0xffe3 && fourCC(signature, 0) + fourCC(signature, 4) === '_JPSJPS_') {
        throw new Error('Choose a standard JPEG. Multi-picture and stereoscopic JPEGs are unavailable.')
      }
    }
    offset += 2 + length
  }
  throw new Error('The JPEG image metadata could not be checked.')
}

// Scan metadata and skip large payload boxes using offsets. Cap work on malformed input.
export async function videoTracks(file: Blob) {
  let inspected = 0
  async function* boxes(start: number, end: number): AsyncGenerator<Box> {
    for (let offset = start; offset + 8 <= end;) {
      if (++inspected > 512) throw new Error('metadata')
      const header = await read(file, offset, Math.min(offset + 16, end))
      const view = new DataView(header)
      const small = view.getUint32(0)
      const width = small === 1 ? 16 : 8
      const size = small === 1 ? Number(view.getBigUint64(8)) : small || end - offset
      if (!Number.isSafeInteger(size) || size < width || size > end - offset) throw new Error('metadata')
      yield { type: fourCC(new Uint8Array(header), 4), start: offset, body: offset + width, end: offset + size }
      offset += size
    }
  }

  async function find(parent: Pick<Box, 'body' | 'end'>, type: string) {
    for await (const box of boxes(parent.body, parent.end)) if (box.type === type) return box
    return null
  }

  let container: 'mp4' | 'mov' | undefined
  let movie: Box | undefined
  let dataStart: number | undefined
  for await (const box of boxes(0, file.size)) {
    if (box.type === 'ftyp' && box.end - box.body >= 8) {
      const bytes = new Uint8Array(await read(file, box.body, Math.min(box.end, box.body + 256)))
      const brands = [fourCC(bytes, 0)]
      for (let i = 8; i + 4 <= bytes.length; i += 4) brands.push(fourCC(bytes, i))
      if (brands[0] === 'qt  ') container = 'mov'
      else if (brands.some(brand => /^(iso[2-9m]|mp4[12]|avc1|M4V |dash|MSNV)$/.test(brand))) container = 'mp4'
    }
    if (box.type === 'moov') movie = box
    if (box.type === 'mdat') dataStart ??= box.start
    if (movie && dataStart !== undefined) break
  }
  if (!container || !movie || dataStart === undefined) throw new Error('format')
  if (movie.start > dataStart) throw new Error('streaming')

  let codec: string | undefined
  let audio: string | undefined
  for await (const track of boxes(movie.body, movie.end)) {
    if (track.type !== 'trak') continue
    const edits = await find(track, 'edts')
    if (edits && await find(edits, 'elst')) throw new Error('edits')
    const media = await find(track, 'mdia')
    if (!media) continue
    const handler = await find(media, 'hdlr')
    if (!handler || handler.body + 12 > handler.end) continue
    const kind = fourCC(new Uint8Array(await read(file, handler.body + 8, handler.body + 12)), 0)
    if (kind !== 'vide' && kind !== 'soun') continue
    const info = await find(media, 'minf')
    const table = info && await find(info, 'stbl')
    const description = table && await find(table, 'stsd')
    if (!description || description.body + 16 > description.end) throw new Error('metadata')
    const count = new DataView(await read(file, description.body + 4, description.body + 8)).getUint32(0)
    const entries: string[] = []
    for await (const entry of boxes(description.body + 8, description.end)) entries.push(entry.type)
    if (entries.length !== count || !entries.length) throw new Error('metadata')
    if (kind === 'vide') {
      if (codec || entries.some(entry => entry !== entries[0])) throw new Error('metadata')
      codec = entries[0]
    } else {
      if (audio || entries.some(entry => entry !== entries[0])) throw new Error('metadata')
      audio = entries[0]
    }
  }
  if (!codec) throw new Error('metadata')
  return { codec, audio, container }
}

export type Attachment = { media: Media; file: File; url: string }

export class PreviewPool {
  private readonly urls = new Set<string>()
  private readonly api: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>
  constructor(api: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'> = URL) { this.api = api }
  open(file: Blob) {
    const url = this.api.createObjectURL(file)
    this.urls.add(url)
    return url
  }
  release(url: string) {
    if (this.urls.delete(url)) this.api.revokeObjectURL(url)
  }
  clear() {
    for (const url of this.urls) this.release(url)
  }
}

function imageDimensions(url: string, signal: AbortSignal) {
  const image = new Image()
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const failed = () => finish(() => reject(new Error('This image could not be opened.')))
    const timeout = setTimeout(failed, 8000)
    function finish(done: () => void) {
      clearTimeout(timeout)
      signal.removeEventListener('abort', failed)
      image.onload = image.onerror = null
      image.removeAttribute('src')
      done()
    }
    image.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = image
      finish(() => resolve({ width, height }))
    }
    image.onerror = failed
    signal.addEventListener('abort', failed, { once: true })
    if (signal.aborted) failed()
    else image.src = url
  })
}

function videoDimensions(url: string, signal: AbortSignal) {
  const video = document.createElement('video')
  video.preload = 'metadata'
  return new Promise<{ width: number; height: number; duration: number }>((resolve, reject) => {
    const failed = () => finish(() => reject(new Error('This browser could not read the video dimensions or duration.')))
    const timeout = setTimeout(failed, 8000)
    function finish(done: () => void) {
      clearTimeout(timeout)
      signal.removeEventListener('abort', failed)
      video.onloadedmetadata = video.onerror = null
      video.removeAttribute('src')
      video.load()
      done()
    }
    video.onloadedmetadata = () => {
      const { videoWidth: width, videoHeight: height, duration } = video
      finish(() => resolve({ width, height, duration }))
    }
    video.onerror = failed
    signal.addEventListener('abort', failed, { once: true })
    if (signal.aborted) failed()
    else video.src = url
  })
}

export async function inspectFile(file: File, format: Format, cover: boolean, pool: PreviewPool, signal: AbortSignal): Promise<Attachment> {
  const mime = file.type
  if (mime !== 'image/jpeg' && mime !== 'video/mp4' && mime !== 'video/quicktime') throw new Error('Choose a JPEG image or an MP4/MOV video with a recognized file type.')
  const kind = mime === 'image/jpeg' ? 'image' : 'video'
  if (!accepts(format, kind, cover)) throw new Error(cover || format === 'Photo' ? 'Choose a JPEG image.' : 'Choose an MP4 or MOV video.')
  const limit = kind === 'image' ? metaPolicy.jpeg.bytes : videoLimits(format).bytes
  if (!file.size || file.size > limit) throw new Error('Choose a non-empty file up to ' + limit / 1_000_000 + ' MB.')
  let tracks: Awaited<ReturnType<typeof videoTracks>> | undefined
  if (kind === 'image') await checkJpeg(file)
  else {
    try { tracks = await videoTracks(file) }
    catch (error) {
      if (error instanceof Error && error.message === 'streaming') throw new Error('Export the video with fast start or web playback enabled.')
      if (error instanceof Error && error.message === 'edits') throw new Error('Export the video without a container edit list.')
      throw new Error('The video format or codec could not be checked.')
    }
    if (tracks.container !== (mime === 'video/mp4' ? 'mp4' : 'mov')) throw new Error('The declared file type does not match the video container.')
    const { codec, audio } = tracks
    if (!metaPolicy.video.codec.some(allowed => allowed === codec)) throw new Error('Choose a video encoded with H.264 or HEVC.')
    if (audio && !metaPolicy.video.audio.some(allowed => allowed === audio)) throw new Error('Choose a video with AAC audio or no audio track.')
  }
  signal.throwIfAborted()
  const url = pool.open(file)
  try {
    const dimensions = kind === 'image' ? await imageDimensions(url, signal) : await videoDimensions(url, signal)
    const media: Media = { id: crypto.randomUUID(), kind, mime, bytes: file.size, ...dimensions, ...tracks,
      ...(kind === 'video' ? { videoDetails: 'unavailable' as const } : {}) }
    const issue = mediaIssue(media, format, cover)
    if (issue) throw new Error(issue)
    return { media, file, url }
  } catch (error) {
    pool.release(url)
    throw error
  }
}
