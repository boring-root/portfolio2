export interface Post {
  slug: string;
  title: string;
  date: string;
  category: string;
  excerpt: string;
  /** Simple HTML body — replace with MDX/Content Collections later */
  body: string;
}

export const posts: Post[] = [
  {
    slug: 'building-slowly',
    title: 'In praise of building slowly',
    date: '2026-09-14',
    category: 'Reflections',
    excerpt:
      'Why I now ship fewer features, delete more code, and measure success in years instead of sprints.',
    body: `
      <p>Somewhere along the way I stopped treating velocity as a virtue. The best decisions I have made as an engineer were the ones that looked, at the time, like moving backwards: deleting a feature, rewriting a module to be smaller, and saying no.</p>
      <h2>The cost of speed</h2>
      <p>Speed is easy to measure and easy to celebrate. But most of the damage in a codebase is not caused by moving too slowly — it is caused by moving quickly in the wrong direction.</p>
      <p>When I look at the projects I am proudest of, none of them were rushed. They were allowed to settle, to be reconsidered, and to be rewritten once I understood the problem better.</p>
      <h2>What slow looks like</h2>
      <p>Building slowly is not the same as doing nothing. It means making fewer, better bets. It means writing the documentation first. It means holding a design in your head for a week before committing it to code.</p>
      <p>The result is software that is smaller, calmer, and easier to change later.</p>
    `,
  },
  {
    slug: 'design-outside-the-computer',
    title: 'Design outside the computer',
    date: '2025-06-02',
    category: 'Tutorial',
    excerpt:
      'A few ways I break out of a rut by working with my hands before I open a code editor.',
    body: `
      <p>When I am stuck on a problem, the worst thing I can do is stare at it through a screen. Screens invite tinkering; paper invites thinking.</p>
      <h2>Start on paper</h2>
      <p>Before I write a single line of CSS, I sketch the layout by hand. The constraints of a pencil are a gift — you cannot undo, so you think before you commit.</p>
      <h2>Constraints breed clarity</h2>
      <p>Limiting your tools forces you to separate the idea from its decoration. A good layout still works as a thumbnail sketch.</p>
    `,
  },
  {
    slug: 'accessible-by-default',
    title: 'Accessible by default',
    date: '2025-02-20',
    category: 'Case Study',
    excerpt:
      'How baking accessibility into a design system saved time and made the whole product better.',
    body: `
      <p>Accessibility is not a checklist you run at the end. The teams that do it well treat it as a property of their components, not a task for their QA engineer.</p>
      <h2>Focus states are a design decision</h2>
      <p>A visible focus ring is not an afterthought. It is part of the interface, and it should look intentional.</p>
      <h2>Semantics first</h2>
      <p>The fastest way to make an interface accessible is to use the elements the browser already gives you. A button that is a button works with a keyboard for free.</p>
    `,
  },
  {
    slug: 'the-joy-of-view-source',
    title: 'The joy of view source',
    date: '2024-11-08',
    category: 'Reflections',
    excerpt:
      'The web is special because anyone can look under the hood. I never want to lose that.',
    body: `
      <p>My whole career started because I could right-click a webpage and choose "view source". That single affordance turned every site into a lesson.</p>
      <h2>An open classroom</h2>
      <p>We should protect the parts of the web that let newcomers learn by reading real code. Minifying everything and hiding the structure makes the web a little less generous.</p>
      <p>When I ship a site, I try to leave it tidy enough that someone curious might learn something from it.</p>
    `,
  },
];

export function getPost(slug: string): Post | undefined {
  return posts.find((p) => p.slug === slug);
}

export function sortPosts(list: Post[] = posts): Post[] {
  return [...list].sort((a, b) => (a.date < b.date ? 1 : -1));
}
