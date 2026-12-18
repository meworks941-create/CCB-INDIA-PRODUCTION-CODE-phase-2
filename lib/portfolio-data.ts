import type { ManualReference } from './portfolio-references'
import type { PortfolioSettings } from './portfolio-projection'

export const DEMO_STORAGE_KEY = 'ccb-india-demo-v1'
export const PORTFOLIO_ENQUIRIES_KEY = 'ccb-india-portfolio-enquiries-v1'

export type PortfolioTemplate = 'editorial' | 'gallery' | 'spotlight' | 'minimal' | 'studio' | 'journal'

export type PortfolioCaseStudy = { id: string; title: string; brand: string; objective: string; deliverables: string; outcomes: string; source: 'CCB India demo' | 'Creator-reported'; testimonial?: string }

export type MediaKitVariant = 'General' | 'Campaign-specific' | 'Brand-specific' | 'Service-specific'
export type MediaKitIncludes = { profile: boolean; basicStats: boolean; contentSamples: boolean; caseStudies: boolean; services: boolean; rateCard: boolean; contact: boolean }

export type PortfolioProfile = {
  /** Published copy is created explicitly; legacy records have no published copy. */
  publishedSnapshot?: PortfolioSnapshot
  publicationRevision?: number
  disclosure?: PortfolioSettings
  references?: ManualReference[]
  achievements?: string[]
  links?: string[]
  name: string
  handle: string
  headline: string
  bio: string
  location: string
  categories: string[]
  skills: string[]
  languages: string[]
  email: string
  template: PortfolioTemplate
  mediaKitVariant: MediaKitVariant
  mediaKitSubject: string
  mediaKitIncludes: MediaKitIncludes
  published: boolean
  showRateCard: boolean
  visibleStats: {
    followers: boolean
    publishedContent: boolean
    views: boolean
    reach: boolean
    interactions: boolean
    engagementRate: boolean
    topContentViews: boolean
  }
  projects: string[]
  caseStudies: PortfolioCaseStudy[]
  collaborations: string[]
  testimonials: string[]
  services: string[]
  rateCard: string
  profileImage: string
  coverImage: string
}

export type PortfolioSnapshot = Pick<PortfolioProfile, 'name' | 'handle' | 'headline' | 'bio' | 'location' | 'categories' | 'skills' | 'languages' | 'email' | 'services' | 'projects' | 'template' | 'references' | 'achievements' | 'links'> & {
  ownerId?: string
  sections?: string[]
  evaluationGrants?: import('./creator-evaluation/disclosure').EvaluationGrant[]
  contentIds?: string[]
  collaborationIds?: string[]
  revision?: number
}

export const portfolioTemplates: { id: PortfolioTemplate; name: string; description: string }[] = [
  { id: 'editorial', name: 'Professional Editorial', description: 'A polished, story-led creator profile.' },
  { id: 'minimal', name: 'Modern Minimal', description: 'Quiet typography and generous breathing room.' },
  { id: 'studio', name: 'Creative Studio', description: 'A contemporary, modular project showcase.' },
  { id: 'spotlight', name: 'Luxury Lifestyle', description: 'A bold cover and refined, image-led introduction.' },
  { id: 'journal', name: 'Dark Professional', description: 'A confident dark canvas for a refined creator profile.' },
  { id: 'gallery', name: 'Media First', description: 'Let the work lead with a visual-first grid.' },
]

export const initialPortfolio: PortfolioProfile = {
  name: 'Wealthcrafter',
  handle: '@askwealthcrafter',
  headline: 'Making money feel a little more human.',
  bio: 'I am Anil Kumar Reddy, a Hyderabad-based financial educator helping young professionals build calmer, more confident money habits. I turn big financial ideas into clear, practical stories for everyday life.',
  location: 'Hyderabad, India',
  categories: ['Personal finance', 'Financial education', 'Investing'],
  skills: ['Financial storytelling', 'Short-form video', 'Money education', 'Community building'],
  languages: ['Telugu', 'English'],
  email: 'collaborate@wealthcrafter.in',
  template: 'editorial',
  mediaKitVariant: 'General',
  mediaKitSubject: 'Creator partnership overview',
  mediaKitIncludes: { profile: true, basicStats: true, contentSamples: true, caseStudies: true, services: true, rateCard: false, contact: true },
  published: false,
  showRateCard: false,
  visibleStats: {
    followers: false,
    publishedContent: false,
    views: false,
    reach: false,
    interactions: false,
    engagementRate: false,
    topContentViews: false,
  },
  projects: ['A practical guide to your first emergency fund', 'Investing basics, without the jargon', 'The monthly money reset'],
  caseStudies: [],
  collaborations: ['FinEdge India', 'GrowWell Learning', 'The Everyday Wallet'],
  testimonials: [
    'Anil made a complex topic feel simple, useful and genuinely relatable to our community.',
    'Thoughtful creative, clear communication and a very smooth collaboration from brief to delivery.',
  ],
  services: ['Instagram Reels', 'Educational carousels', 'Campaign storytelling', 'UGC and creator-led video'],
  rateCard: 'Reel from ₹22,000 · Carousel from ₹14,000 · Story set from ₹8,000',
  profileImage: '/images/wealthcrafter-portrait.png',
  coverImage: '/images/wealthcrafter-cover.png',
}

export function portfolioPath(handle: string, mediaKit = false) {
  const slug = encodeURIComponent(handle.replace(/^@/, '').trim() || 'wealthcrafter')
  return `${mediaKit ? '/media-kit' : '/portfolio'}/${slug}`
}
