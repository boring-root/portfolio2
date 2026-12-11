export interface Project {
  title: string;
  year: number;
  category: string;
  href: string;
  description: string;
  /** Two colors used to generate the hover-preview gradient */
  colors: [string, string];
}

export const projects: Project[] = [
  {
    title: 'Northwind Dashboard',
    year: 2026,
    category: 'Web App',
    href: '#',
    description:
      'A data-dense analytics dashboard built with a component-driven design system.',
    colors: ['#6ea8fe', '#3b5bdb'],
  },
  {
    title: 'Open Atlas',
    year: 2026,
    category: 'Open Source',
    href: '#',
    description:
      'An open dataset explorer for city boundaries with an accessible map UI.',
    colors: ['#8ce99a', '#2f9e44'],
  },
  {
    title: 'Monospace',
    year: 2025,
    category: 'Site',
    href: '#',
    description:
      'A minimal publishing platform focused on reading comfort and speed.',
    colors: ['#ffd43b', '#f08c00'],
  },
  {
    title: 'Lissajous',
    year: 2025,
    category: 'Tool',
    href: '#',
    description:
      'A tiny generative art toy for exploring parametric curves in the browser.',
    colors: ['#e599f7', '#9c36b5'],
  },
  {
    title: 'Retro Grade',
    year: 2024,
    category: 'Design System',
    href: '#',
    description:
      'A themeable component library with tokens for light and dark modes.',
    colors: ['#ffa94d', '#d9480f'],
  },
  {
    title: 'Photogrid',
    year: 2024,
    category: 'Template',
    href: '#',
    description:
      'A zero-config photo portfolio generator that stays fast as you scale.',
    colors: ['#74c0fc', '#1971c2'],
  },
  {
    title: 'Field Notes',
    year: 2023,
    category: 'Writing',
    href: '#',
    description:
      'A collection of essays on design, tooling, and building for the web.',
    colors: ['#63e6be', '#0ca678'],
  },
  {
    title: 'Hello World',
    year: 2022,
    category: 'Experiment',
    href: '#',
    description:
      'The very first thing I shipped after learning to view source.',
    colors: ['#ff8787', '#c92a2a'],
  },
];
