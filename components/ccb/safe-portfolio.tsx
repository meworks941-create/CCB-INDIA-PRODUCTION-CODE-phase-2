import type { MediaKit, PortfolioProjection, PortfolioSection } from '@/lib/portfolio-projection'

export const formatPortfolioMetric = (value: number, unit: string) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value) + (unit === '%' ? '%' : '')

/** Every renderer receives only the authorized disclosure model. */
export function SafePortfolio({ value, kit }: { value: PortfolioProjection; kit?: MediaKit }) {
  const sections: Record<PortfolioSection, React.ReactNode> = {
    about: (value.bio || value.location) && <section><h3>About</h3>{value.bio && <p>{value.bio}</p>}{value.location && <p>{value.location}</p>}</section>,
    expertise: !!(value.categories.length || value.skills.length || value.languages.length) && <section><h3>Expertise</h3>
      {!!value.categories.length && <p>{value.categories.join(' · ')}</p>}{!!value.skills.length && <p>{value.skills.join(' · ')}</p>}
      {!!value.languages.length && <p>Languages · {value.languages.join(' · ')}</p>}</section>,
    services: !!value.services.length && <section><h3>Formats and services</h3><p>{value.services.join(' · ')}</p></section>,
    projects: !!(value.projects.length || value.content?.length) && <section><h3>Selected work</h3>
      {value.content?.map(item => <div className="c14-reference" key={item.id}>
        <strong>{item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}</strong>
        <small>{[item.format, item.publishedOn, item.source].filter(Boolean).join(' · ')}</small>
        {item.description && <p>{item.description}</p>}
      </div>)}{!!value.projects.length && <><ul>{value.projects.map(project => <li key={project}>{project}</li>)}</ul><small>Descriptions supplied by the creator.</small></>}</section>,
    collaborations: !!value.collaborations.length && <section><h3>Collaboration experience</h3>
      <ul>{value.collaborations.map(item => <li key={item.id}>{item.title} · {item.source} · {item.status}</li>)}</ul></section>,
    achievements: !!value.achievements?.length && <section><h3>Achievements</h3><ul>{value.achievements.map(item => <li key={item}>{item}</li>)}</ul><small>Creator reported.</small></section>,
    contact: (value.email || !!value.links?.length) && <section><h3>Contact and links</h3>
      {value.email && <p><a href={'mailto:' + value.email}>{value.email}</a></p>}
      {value.links?.map(link => <p key={link}><a href={link} target="_blank" rel="noreferrer">{link}</a></p>)}</section>,
    analytics: !!value.metrics.length && <section><h3>Account highlights</h3><div className="c14-metrics">{value.metrics.map(metric => <div key={metric.id + ':' + (metric.referenceId ?? metric.format ?? '')}>
      <strong>{metric.distribution ? metric.label : formatPortfolioMetric(metric.value, metric.unit)}</strong>
      {metric.distribution ? <ul>{metric.distribution.map(item => <li key={item.label}>{item.label} · {formatPortfolioMetric(item.share * 100, '%')}</li>)}</ul> : <span>{metric.label}</span>}
      <small>{metric.context} · observed {metric.observedOn}</small>
    </div>)}</div></section>,
  }
  return <article className={'c14-document c14-' + (kit?.layout ?? value.template ?? 'editorial')}>
    <header><p className="c14-kicker">{kit?.title ?? 'Creator portfolio'}</p><h1>{value.name}</h1><p>{value.handle}</p><h2>{value.headline}</h2>
      {kit?.generatedAt && <small>Prepared {kit.generatedAt.slice(0, 10)}</small>}</header>
    {value.sections.map(section => <div className="c14-section" key={section}>{sections[section]}</div>)}
  </article>
}
