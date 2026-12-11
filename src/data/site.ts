export type SocialKey = 'github' | 'linkedin' | 'mail' | 'rss';

export interface Social {
  key: SocialKey;
  label: string;
  href: string;
}

export interface NavItem {
  label: string;
  href: string;
}

export const site = {
  /** Replace these placeholders with your real details */
  name: '[Your Name]',
  role: 'Software Engineer',
  location: 'Somewhere on Earth',
  /** Used for <title> fallback and footer */
  tagline: 'I build thoughtful things for the web.',
  description:
    'A developer portfolio template — placeholder content, ready to make your own.',
  email: 'you@example.com',
  url: 'https://example.com',
  /** Small line shown at the very bottom */
  footerNote: '© [Your Name]. Built with Astro.',

  /** Primary navigation (header) */
  nav: [
    { label: 'Home', href: '/' },
    { label: 'Projects', href: '/projects' },
    { label: 'Writing', href: '/writing' },
    { label: 'About', href: '/about' },
  ] satisfies NavItem[],

  /** Full footer navigation */
  footerNav: [
    { label: 'Home', href: '/' },
    { label: 'About', href: '/about' },
    { label: 'Projects', href: '/projects' },
    { label: 'Writing', href: '/writing' },
  ] satisfies NavItem[],

  socials: [
    { key: 'github', label: 'GitHub', href: 'https://github.com' },
    { key: 'linkedin', label: 'LinkedIn', href: 'https://linkedin.com' },
    { key: 'mail', label: 'Email', href: 'mailto:you@example.com' },
    { key: 'rss', label: 'RSS', href: '/rss.xml' },
  ] satisfies Social[],
} as const;
