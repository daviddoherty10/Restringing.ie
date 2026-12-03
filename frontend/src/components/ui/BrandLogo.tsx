type BrandLogoProps = { variant?: 'home' | 'marketplace' }

export function BrandLogo({ variant = 'home' }: BrandLogoProps) {
  const mark = <span className="workshop-mark" aria-hidden="true" />
  if (variant === 'marketplace') {
    return <a className="marketplace-brand" href="/" title="Home"><span className="marketplace-brand-icon" aria-hidden="true">{mark}</span>Restringing<span className="marketplace-brand-domain">.ie</span></a>
  }
  return <a className="logo" href="/" title="Home"><span className="logo-mark" aria-hidden="true">{mark}</span><span>Restringing<span className="logo-domain">.ie</span></span></a>
}
