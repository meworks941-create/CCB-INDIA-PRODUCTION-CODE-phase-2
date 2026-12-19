/** The supplied artwork includes the wordmark and trademark. */
export function BrandLogo({emblem = false}: {emblem?: boolean}) {
  return <img className={emblem ? 'ccb-logo ccb-emblem' : 'ccb-logo'}
    src={emblem ? '/brand/emblem.webp' : '/brand/ccb-india.webp'}
    width={emblem ? 365 : 1133} height={365} alt="CCB India" decoding="async" />
}

export function BrandHeading() {
  return <div className="ccb-heading">
    <BrandLogo />
    <p>Chamber of Creators &amp; Brands · Non-Profit</p>
  </div>
}

export function PublicLinks() {
  const href = process.env.NEXT_PUBLIC_CCB_PRIVACY_URL
  if (!href) return null
  try {
    const url = new URL(href)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return <footer className="ccb-public-links"><a href={url.href} target="_blank" rel="noopener noreferrer">Privacy Policy</a></footer>
  } catch { return null }
}
