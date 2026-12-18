'use client'

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ArrowDown, ArrowUp, FileImage, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { metaPolicy, moveItem, type Format } from '@/lib/content-studio/contracts'
import { inspectFile, PreviewPool, type Attachment } from '@/lib/content-studio/media'
import { EmptyState, Section } from './insight-kit'
import s from './content-studio.module.css'

export function useStudioMedia() {
  const [pool] = useState(() => new PreviewPool())
  const [media, setMedia] = useState<Attachment[]>([])
  const [cover, setCover] = useState<Attachment>()
  const [checking, setChecking] = useState(false)
  const [fileIssue, setFileIssue] = useState('')
  const job = useRef<AbortController>(null)

  useEffect(() => () => {
    job.current?.abort()
    pool.clear()
  }, [pool])

  function clear() {
    job.current?.abort()
    job.current = null
    pool.clear()
    setMedia([])
    setCover(undefined)
    setChecking(false)
    setFileIssue('')
  }

  async function select(files: readonly File[], format: Format, isCover = false) {
    if (job.current || !files.length) return
    const carousel = !isCover && format === 'Carousel'
    const total = carousel ? media.length + files.length : files.length
    if (total > (carousel ? metaPolicy.carousel.max : 1)) {
      setFileIssue(carousel ? 'A carousel can contain up to 20 items.' : 'Choose one file.')
      return
    }
    const controller = new AbortController()
    job.current = controller
    setChecking(true)
    setFileIssue('')
    const next: Attachment[] = []
    try {
      for (const file of files) next.push(await inspectFile(file, format, isCover, pool, controller.signal))
      controller.signal.throwIfAborted()
      if (isCover) {
        if (cover) pool.release(cover.url)
        setCover(next[0])
      } else if (carousel) setMedia([...media, ...next])
      else {
        media.forEach(item => pool.release(item.url))
        setMedia(next)
      }
    } catch (error) {
      next.forEach(item => pool.release(item.url))
      if (!controller.signal.aborted) setFileIssue(error instanceof Error ? error.message : 'The selected files could not be checked.')
    } finally {
      if (job.current === controller) {
        job.current = null
        setChecking(false)
      }
    }
  }

  function remove(item: Attachment) {
    pool.release(item.url)
    if (item === cover) setCover(undefined)
    else setMedia(media.filter(entry => entry !== item))
    setFileIssue('')
  }

  return { media, cover, checking, fileIssue, clear, select, remove, move: (from: number, to: number) => setMedia(current => moveItem(current, from, to)) }
}

type MediaControl = ReturnType<typeof useStudioMedia>

export function MediaPicker({ format, control, disabled }: { format: Format; control: MediaControl; disabled: boolean }) {
  const carousel = format === 'Carousel'
  const accepts = format === 'Photo' ? 'image/jpeg' : format === 'Reel' ? 'video/mp4,video/quicktime' : 'image/jpeg,video/mp4,video/quicktime'
  const choose = (event: ChangeEvent<HTMLInputElement>, cover = false) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    void control.select(files, format, cover)
  }
  return <div className={s.fields}>
    <label className="form-field"><span>{carousel ? 'Carousel media' : 'Media file'}</span>
      <input className={s.file} type="file" accept={accepts} multiple={carousel} disabled={disabled || control.checking} onChange={choose} aria-describedby="studio-file-note" />
      <small id="studio-file-note" className="field-hint">{carousel ? '2–20 JPEGs or MP4/MOV videos. The first item sets the carousel crop.' : format === 'Photo' ? 'JPEG up to 8 MB.' : format === 'Reel' ? 'MP4 or MOV, 3 seconds to 15 minutes.' : 'JPEG or MP4/MOV. Vertical media works best.'}</small>
    </label>
    {format === 'Reel' && <label className="form-field"><span>Reel cover <small className="field-hint">(optional)</small></span>
      <input className={s.file} type="file" accept="image/jpeg" disabled={disabled || control.checking} onChange={event => choose(event, true)} />
    </label>}
    {control.checking && <p role="status" className="field-hint">Checking selected files…</p>}
    {control.fileIssue && <p role="alert" className={s.issue}>{control.fileIssue}</p>}
  </div>
}

export function StudioPreview({ format, control, locked, reviewing }: { format: Format; control: MediaControl; locked: boolean; reviewing: boolean }) {
  const { media, cover } = control
  const preview = (item: Attachment, coverImage = false) => item.media.kind === 'image'
    ? <img src={item.url} alt={coverImage ? 'Selected Reel cover preview' : 'Selected JPEG preview'} />
    : <video src={item.url} preload="metadata" controls playsInline aria-label="Selected video preview" />
  const list = cover ? [...media, cover] : media
  return <Section id="studio-preview" title={reviewing ? 'Media for review' : 'Preview'} subtitle={format === 'Carousel' && media.length ? 'Items appear in this order.' : undefined}>
    {list.length ? <ol className={format === 'Carousel' ? s.carousel : s.preview}>
      {list.map((item, index) => <li key={item.media.id}>
        {preview(item, item === cover)}
        <div className={s.previewDetails}>
          <span>{item === cover ? 'Reel cover' : format === 'Carousel' ? 'Item ' + (index + 1) : item.media.kind === 'image' ? 'Photo' : 'Video'}</span>
          {!locked && <div className={s.mediaActions}>
            {format === 'Carousel' && <>
              <Button type="button" variant="outline" size="icon-sm" disabled={control.checking || index === 0} aria-label={'Move item ' + (index + 1) + ' earlier'} onClick={() => control.move(index, index - 1)}><ArrowUp /></Button>
              <Button type="button" variant="outline" size="icon-sm" disabled={control.checking || index === media.length - 1} aria-label={'Move item ' + (index + 1) + ' later'} onClick={() => control.move(index, index + 1)}><ArrowDown /></Button>
            </>}
            <Button type="button" variant="outline" size="icon-sm" disabled={control.checking} aria-label={item === cover ? 'Remove cover' : 'Remove item ' + (index + 1)} onClick={() => control.remove(item)}><Trash2 /></Button>
          </div>}
        </div>
      </li>)}
    </ol> : <EmptyState title="No media selected" body="Choose a file to see how it looks here." compact />}
    {list.some(item => item.media.videoDetails === 'unavailable') && <p className={s.note}>The browser checked the video format, size, dimensions, duration and video codec. Full encoding checks require the publishing service.</p>}
  </Section>
}
