import { z } from 'astro/zod';
import profile from './site.json';

export type SocialKey = 'github' | 'linkedin' | 'hackerrank' | 'mail';

export interface Social {
  key: SocialKey;
  label: string;
  href: string;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface AboutSection {
  heading: string;
  body: string;
}

export interface Site {
  name: string;
  role: string;
  location: string;
  tagline: string;
  description: string;
  email: string;
  url: string;
  footerNote: string;
  socials: Social[];
  about: {
    heading: string;
    intro: string;
    sections: AboutSection[];
  };
  nav: NavItem[];
  footerNav: NavItem[];
}

const profileSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  location: z.string().min(1),
  tagline: z.string(),
  description: z.string(),
  email: z.string().email(),
  url: z.string().url(),
  footerNote: z.string(),
  socials: z.array(
    z.object({
      key: z.enum(['github', 'linkedin', 'hackerrank', 'mail']),
      label: z.string(),
      href: z.string(),
    }),
  ),
  about: z.object({
    heading: z.string().min(1),
    intro: z.string(),
    sections: z.array(
      z.object({
        heading: z.string(),
        body: z.string(),
      }),
    ),
  }),
});

const data = profileSchema.parse(profile);

const socials: Social[] = data.socials.map((social) =>
  social.key === 'mail'
    ? { ...social, href: `mailto:${data.email}` }
    : social,
);

export const site: Site = {
  ...data,
  socials,
  nav: [
    { label: 'Home', href: '/' },
    { label: 'Projects', href: '/projects' },
    { label: 'Credentials', href: '/credentials' },
    { label: 'About', href: '/about' },
  ],
  footerNav: [
    { label: 'Home', href: '/' },
    { label: 'About', href: '/about' },
    { label: 'Projects', href: '/projects' },
    { label: 'Credentials', href: '/credentials' },
  ],
};
