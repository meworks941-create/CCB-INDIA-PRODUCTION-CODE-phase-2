'use client'

import { releaseScope } from '@/lib/release-scope'
import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react'
import { CircleHelp, ShieldCheck, X } from 'lucide-react'
import type { ContentItem } from '@/lib/ccb-data'

export type NewPostPayload = { title: string; caption: string; format: string; date: string; time?: string; status: 'Draft' | 'Scheduled' | 'Published'; mediaName?: string; mediaId?: string }

type PostComposerProps = { onClose: () => void; onSubmit: (post: NewPostPayload) => void; initialDate?: string; post?: ContentItem; allowPublish: boolean }
export function PostComposer({ onClose, onSubmit, initialDate, post, allowPublish }: PostComposerProps) {
  const [title, setTitle] = useState(post?.title ?? '')
  const [caption, setCaption] = useState(post?.caption ?? '')
  const [format, setFormat] = useState(post?.format ?? 'Reel')
  const [date, setDate] = useState(initialDate ?? post?.date ?? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`)
  const [time, setTime] = useState(post?.time ?? '18:00')
  const [mediaName, setMediaName] = useState(post?.mediaName ?? '')
  const [mediaId, setMediaId] = useState(post?.mediaId ?? '')
  const [uploadStatus, setUploadStatus] = useState('')
  const [preview, setPreview] = useState('')
  const [previewType, setPreviewType] = useState<'image' | 'video' | ''>('')
  const [isDragging, setIsDragging] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const approvalBlocked = Boolean(post?.applicationId && post.approvalStatus !== 'Approved')

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const submit = (status: NewPostPayload['status']) => {
    if (!releaseScope.instagramPublishing && status !== 'Draft') return
    if (!title.trim() || (mediaName && !mediaId) || publishing || (approvalBlocked && status !== 'Draft') || (status === 'Published' && !allowPublish)) return
    const payload = { title: title.trim(), caption: caption.trim(), format, date, time, status, mediaName: allowPublish ? mediaName || undefined : post?.mediaName, mediaId: allowPublish ? mediaId || undefined : post?.mediaId }
    if (status === 'Published') {
      setPublishing(true)
      setUploadStatus('Simulating publication to this workspaceâ€™s own demo accountâ€¦')
      window.setTimeout(() => onSubmit(payload), 550)
      return
    }
    onSubmit(payload)
  }

  const acceptMediaFile = (file?: File) => {
    setMediaName(file?.name ?? '')
    setMediaId('')
    setPreviewType('')
    setUploadStatus('')
    if (!file) { setPreview(''); return }
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      setMediaName('')
      setUploadStatus('Choose an image or video file for a temporary preview.')
      setPreview('')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      setMediaName('')
      setUploadStatus('Choose a file smaller than 25 MB for the temporary browser preview.')
      setPreview('')
      return
    }
    setPreview(URL.createObjectURL(file))
    setPreviewType(file.type.startsWith('video/') ? 'video' : 'image')
    setMediaId(crypto.randomUUID())
    setUploadStatus('Temporary browser preview only. Media bytes are not uploaded or saved.')
  }

  const handleMediaChange = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; event.target.value = ''; acceptMediaFile(file) }
  const handleMediaDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    acceptMediaFile(event.dataTransfer.files?.[0])
  }

  const mediaBlocked = Boolean(mediaName && !mediaId && mediaName !== post?.mediaName)
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (!publishing && event.target === event.currentTarget) onClose() }}>
    <section className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="post-dialog-title">
      <div className="drawer-head"><div><h2 id="post-dialog-title">{post ? 'Edit content' : 'Create content'}</h2><p className="panel-description">{!releaseScope.instagramPublishing ? 'Save content details and a date for your calendar.' : post ? 'Update the content details, date or demo publishing status.' : allowPublish ? 'Draft, schedule or simulate publishing to your content history.' : 'Save a draft or edit its schedule in the demo calendar.'}</p></div><button className="drawer-close" onClick={onClose} aria-label="Close dialog" disabled={publishing}><X size={16} /></button></div>
      <div className="form-stack">
        <div className="form-field"><label htmlFor="post-title">Post title</label><input id="post-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. 3 money habits for 2026" autoFocus /></div>
        <div className="form-field"><label htmlFor="post-caption">Caption</label><textarea id="post-caption" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Write a caption, add hashtags, and set the tone..." maxLength={2200} /><span className="field-hint">{caption.length} / 2,200 characters</span></div>
        <div className="form-row"><div className="form-field"><label htmlFor="post-format">Format</label><select id="post-format" value={format} onChange={(event) => setFormat(event.target.value)}><option>Reel</option><option>Photo</option><option>Carousel</option><option>Story</option><option>Video</option></select></div><div className="form-field"><label htmlFor="post-date">{releaseScope.instagramPublishing ? 'Publish date' : 'Planned date'}</label><input id="post-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div><div className="form-field"><label htmlFor="post-time">{releaseScope.instagramPublishing ? 'Publish time' : 'Planned time'} Â· IST</label><input id="post-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} /></div></div>
        <div className={`media-dropzone ${isDragging ? 'is-dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }} onDragLeave={() => setIsDragging(false)} onDrop={handleMediaDrop}><label htmlFor="post-media">Drop a photo or video here, or choose a file</label><input id="post-media" type="file" accept="image/*,video/*" onChange={handleMediaChange} /><span className="field-hint">Files are previewed temporarily in this browser and are never uploaded or stored.</span>{uploadStatus && <span className="field-hint" role="status">{uploadStatus}</span>}</div>
        <div className="studio-ai-suggestions"><div><strong>Simulated AI studio ideas</strong><span>Rule-based suggestions Â· no external AI service</span></div><button type="button" onClick={() => setCaption((current) => `${current ? `${current.trim()}\n\n` : ''}Hereâ€™s one small change that can make a meaningful difference.`)}>Add hook</button><button type="button" onClick={() => setCaption((current) => `${current ? `${current.trim()}\n\n` : ''}Save this for your next planning session. #CreatorTips #IndiaCreates`)}>Add caption + hashtags</button></div>
        {(preview || (allowPublish && mediaName)) && <div className="content-preview">{preview && (previewType === 'video' ? <video className="upload-preview" src={preview} aria-label="Temporary selected video preview" controls playsInline /> : <img className="upload-preview" src={preview} alt="Temporary selected media preview" />)}<span>{mediaName}</span></div>}
      </div>
      <div className="dialog-actions"><button className="small-button" onClick={() => submit('Draft')} disabled={!title.trim() || mediaBlocked || publishing}>{!releaseScope.instagramPublishing && post ? 'Save changes' : 'Save draft'}</button>{releaseScope.instagramPublishing && <button className="small-button" onClick={() => submit('Scheduled')} disabled={!title.trim() || mediaBlocked || publishing || approvalBlocked}>Schedule</button>}{releaseScope.instagramPublishing && allowPublish && <button className="small-button primary" onClick={() => submit('Published')} disabled={!title.trim() || mediaBlocked || publishing || approvalBlocked}>{publishing ? 'Publishingâ€¦' : 'Publish now'}</button>}</div>
      {releaseScope.instagramPublishing && approvalBlocked && <p className="field-hint" role="status">A campaign deliverable needs brand approval before it can be scheduled or published.</p>}
      {releaseScope.instagramPublishing && <p className="field-hint dialog-footnote">Publishing is simulated only; CCB India will not post to Instagram. Scheduled content saves metadata only; attach the temporary media again for any future real publish.</p>}
    </section>
  </div>
}
