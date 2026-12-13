interface Project {
  id: string;
  title: string;
  year: number;
  category: string;
  href: string;
  description: string;
  colors: [string, string];
  order: number;
}

interface Post {
  id: string;
  title: string;
  date: string;
  category: string;
  excerpt: string;
  body: string;
}

interface Upload {
  name: string;
  url: string;
}

type SocialKey = 'github' | 'linkedin' | 'mail' | 'rss';

interface Social {
  key: SocialKey;
  label: string;
  href: string;
}

interface AboutSection {
  heading: string;
  body: string;
}

interface SiteData {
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
  [key: string]: unknown;
}

interface ProfileDraft {
  name: string;
  role: string;
  location: string;
  tagline: string;
  description: string;
  email: string;
  url: string;
  footerNote: string;
  github: string;
  linkedin: string;
  about: {
    heading: string;
    intro: string;
    sections: AboutSection[];
  };
}

interface ContentResponse {
  projects: { id: string; text: string }[];
  posts: { id: string; text: string }[];
  uploads: { name: string; url: string }[];
  site: string;
}

const PROJECTS_DIR = 'src/content/projects';
const WRITING_DIR = 'src/content/writing';
const UPLOADS_DIR = 'public/images/uploads';
const SITE_PATH = 'src/data/site.json';

const localError = document.querySelector<HTMLElement>('#local-error')!;
const localBar = document.querySelector<HTMLElement>('#local-bar')!;
const connectionEl = document.querySelector<HTMLElement>('#connection')!;
const refreshBtn = document.querySelector<HTMLButtonElement>('#refresh')!;

const projectForm = document.querySelector<HTMLFormElement>('#project-form')!;
const postForm = document.querySelector<HTMLFormElement>('#post-form')!;
const profileForm = document.querySelector<HTMLFormElement>('#profile-form')!;
const projectsList = document.querySelector<HTMLUListElement>('#projects-list')!;
const postsList = document.querySelector<HTMLUListElement>('#posts-list')!;
const projectsEmpty = document.querySelector<HTMLElement>('#projects-empty')!;
const postsEmpty = document.querySelector<HTMLElement>('#posts-empty')!;
const uploadsGrid = document.querySelector<HTMLElement>('#uploads-grid')!;
const uploadsEmpty = document.querySelector<HTMLElement>('#uploads-empty')!;
const workspace = document.querySelector<HTMLElement>('#workspace')!;
const statusEl = document.querySelector<HTMLElement>('#status')!;
const countProjects = document.querySelector<HTMLElement>('#count-projects')!;
const countWriting = document.querySelector<HTMLElement>('#count-writing')!;
const countUploads = document.querySelector<HTMLElement>('#count-uploads')!;
const projectFile = document.querySelector<HTMLElement>('#project-file')!;
const postFile = document.querySelector<HTMLElement>('#post-file')!;
const projectFormTitle = document.querySelector<HTMLElement>('#project-form-title')!;
const postFormTitle = document.querySelector<HTMLElement>('#post-form-title')!;
const profileFile = document.querySelector<HTMLElement>('#profile-file')!;
const aboutSections = document.querySelector<HTMLElement>('#about-sections')!;
const addSectionBtn = document.querySelector<HTMLButtonElement>('#add-section')!;
const uploadInput = document.querySelector<HTMLInputElement>('#upload-input')!;
const uploadButton = document.querySelector<HTMLButtonElement>('#upload-button')!;
const dropzone = document.querySelector<HTMLElement>('#dropzone')!;

let projects: Project[] = [];
let posts: Post[] = [];
let uploads: Upload[] = [];
let siteData: SiteData | null = null;
let editingProjectId: string | null = null;
let editingPostId: string | null = null;
let toastTimer: number | undefined;

function toast(message: string, isError = false): void {
  statusEl.textContent = message;
  statusEl.classList.toggle('is-error', isError);
  statusEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    statusEl.hidden = true;
  }, 5000);
}

function errorMessage(error: unknown): string {
  if (error instanceof TypeError) return 'Could not reach the local editor API.';
  if (error instanceof Error) return error.message;
  return String(error);
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function uniqueId(base: string, taken: Set<string>): string {
  const stem = base || 'untitled';
  let id = stem;
  let n = 2;
  while (taken.has(id)) id = `${stem}-${n++}`;
  return id;
}

function localToday(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function getField(form: HTMLFormElement, name: string): string {
  const el = form.elements.namedItem(name);
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
    ? el.value
    : '';
}

function setField(form: HTMLFormElement, name: string, value: string): void {
  const el = form.elements.namedItem(name);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.value = value;
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function localRequest<T>(action: string, body?: unknown): Promise<T> {
  const response = await fetch(`/__admin/${action}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // The API should always return JSON; keep the status fallback below.
  }

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Local editor error ${response.status}`;
    throw new Error(message);
  }

  return data as T;
}

function parsePost(id: string, raw: string): Post | null {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;

  const data: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      try {
        value = JSON.parse(value) as string;
      } catch {
        // Keep the raw value if it is not valid JSON.
      }
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    data[m[1]] = value;
  }

  return {
    id,
    title: data.title ?? '',
    date: (data.date ?? '').slice(0, 10),
    category: data.category ?? '',
    excerpt: data.excerpt ?? '',
    body: match[2].replace(/^\s*\n/, '').replace(/\s+$/, ''),
  };
}

function parseProjects(entries: { id: string; text: string }[]): Project[] {
  const parsed = entries.map(({ id, text }) => {
    try {
      const data = JSON.parse(text) as Omit<Project, 'id'>;
      return { id, ...data };
    } catch {
      return null;
    }
  });

  return parsed
    .filter((project): project is Project => project !== null)
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

function parsePosts(entries: { id: string; text: string }[]): Post[] {
  return entries
    .map(({ id, text }) => parsePost(id, text))
    .filter((post): post is Post => post !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function renderProjects(): void {
  projectsList.replaceChildren();
  projectsEmpty.hidden = projects.length > 0;
  countProjects.textContent = String(projects.length);

  for (const project of projects) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item';
    if (project.id === editingProjectId) button.classList.add('is-active');

    const title = document.createElement('span');
    title.className = 'item-title';
    title.textContent = project.title;

    const meta = document.createElement('span');
    meta.className = 'item-meta';
    meta.textContent = `${project.year} · ${project.category}`;

    button.append(title, meta);
    button.addEventListener('click', () => openProject(project));
    li.append(button);
    projectsList.append(li);
  }
}

function renderPosts(): void {
  postsList.replaceChildren();
  postsEmpty.hidden = posts.length > 0;
  countWriting.textContent = String(posts.length);

  for (const post of posts) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item';
    if (post.id === editingPostId) button.classList.add('is-active');

    const title = document.createElement('span');
    title.className = 'item-title';
    title.textContent = post.title;

    const meta = document.createElement('span');
    meta.className = 'item-meta';
    meta.textContent = `${post.date} · ${post.category}`;

    button.append(title, meta);
    button.addEventListener('click', () => openPost(post));
    li.append(button);
    postsList.append(li);
  }
}

function renderUploads(): void {
  uploadsGrid.replaceChildren();
  uploadsEmpty.hidden = uploads.length > 0;
  countUploads.textContent = String(uploads.length);

  for (const upload of uploads) {
    const card = document.createElement('div');
    card.className = 'upload';

    const img = document.createElement('img');
    img.src = upload.url;
    img.alt = upload.name;
    img.loading = 'lazy';

    const body = document.createElement('div');
    body.className = 'upload-body';

    const name = document.createElement('span');
    name.className = 'upload-name';
    name.textContent = upload.name;

    const actions = document.createElement('div');
    actions.className = 'upload-actions';

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn small';
    copy.textContent = 'Copy path';
    copy.addEventListener('click', async () => {
      const path = `/images/uploads/${upload.name}`;
      try {
        await navigator.clipboard.writeText(path);
        toast(`Copied ${path}`);
      } catch {
        toast('Could not copy to the clipboard', true);
      }
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-danger small';
    remove.textContent = 'Delete';
    remove.addEventListener('click', async () => {
      if (!confirm(`Delete ${upload.name}?`)) return;
      try {
        await localRequest('delete', { kind: 'upload', id: upload.name });
        await loadAll();
        toast('Image deleted');
      } catch (error) {
        toast(`Delete failed: ${errorMessage(error)}`, true);
      }
    });

    actions.append(copy, remove);
    body.append(name, actions);
    card.append(img, body);
    uploadsGrid.append(card);
  }
}

function openProject(project: Project): void {
  editingProjectId = project.id;
  projectFormTitle.textContent = 'Edit project';
  projectFile.textContent = `${PROJECTS_DIR}/${project.id}.json`;
  setField(projectForm, 'title', project.title);
  setField(projectForm, 'year', String(project.year));
  setField(projectForm, 'order', String(project.order));
  setField(projectForm, 'category', project.category);
  setField(projectForm, 'href', project.href);
  setField(projectForm, 'description', project.description);
  setField(projectForm, 'color1', project.colors[0]);
  setField(projectForm, 'color2', project.colors[1]);
  projectForm.hidden = false;
  renderProjects();
  projectForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function newProject(): void {
  editingProjectId = null;
  const nextOrder = projects.reduce((max, p) => Math.max(max, p.order), -1) + 1;
  projectFormTitle.textContent = 'New project';
  projectFile.textContent = 'The file name is created from the title.';
  projectForm.reset();
  setField(projectForm, 'year', String(new Date().getFullYear()));
  setField(projectForm, 'order', String(nextOrder));
  setField(projectForm, 'href', '#');
  setField(projectForm, 'color1', '#6ea8fe');
  setField(projectForm, 'color2', '#3b5bdb');
  projectForm.hidden = false;
  renderProjects();
  (projectForm.elements.namedItem('title') as HTMLInputElement | null)?.focus();
}

function openPost(post: Post): void {
  editingPostId = post.id;
  postFormTitle.textContent = 'Edit post';
  postFile.textContent = `${WRITING_DIR}/${post.id}.md`;
  setField(postForm, 'title', post.title);
  setField(postForm, 'date', post.date);
  setField(postForm, 'category', post.category);
  setField(postForm, 'excerpt', post.excerpt);
  setField(postForm, 'body', post.body);
  postForm.hidden = false;
  renderPosts();
  postForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function newPost(): void {
  editingPostId = null;
  postFormTitle.textContent = 'New post';
  postFile.textContent = 'The file name is created from the title.';
  postForm.reset();
  setField(postForm, 'date', localToday());
  postForm.hidden = false;
  renderPosts();
  (postForm.elements.namedItem('title') as HTMLInputElement | null)?.focus();
}

function addSectionRow(section: AboutSection = { heading: '', body: '' }): void {
  const row = document.createElement('div');
  row.className = 'section-row';

  const headingLabel = document.createElement('label');
  headingLabel.append('Section heading');
  const headingInput = document.createElement('input');
  headingInput.type = 'text';
  headingInput.className = 'section-heading';
  headingInput.value = section.heading;
  headingInput.autocomplete = 'off';
  headingLabel.append(headingInput);

  const bodyLabel = document.createElement('label');
  bodyLabel.append('Body');
  const bodyInput = document.createElement('textarea');
  bodyInput.className = 'section-body';
  bodyInput.rows = 5;
  bodyInput.value = section.body;
  bodyLabel.append(bodyInput);

  const actions = document.createElement('div');
  actions.className = 'section-row-actions';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-danger small';
  remove.textContent = 'Remove section';
  remove.addEventListener('click', () => row.remove());
  actions.append(remove);

  row.append(headingLabel, bodyLabel, actions);
  aboutSections.append(row);
}

function collectSections(): AboutSection[] {
  return Array.from(aboutSections.querySelectorAll<HTMLElement>('.section-row'))
    .map((row) => ({
      heading:
        row.querySelector<HTMLInputElement>('.section-heading')?.value.trim() ??
        '',
      body:
        row.querySelector<HTMLTextAreaElement>('.section-body')?.value.trim() ??
        '',
    }))
    .filter((section) => section.heading || section.body);
}

function socialHref(key: SocialKey): string {
  return siteData?.socials?.find((social) => social.key === key)?.href ?? '';
}

function renderProfile(): void {
  if (!siteData) {
    profileForm.hidden = true;
    return;
  }

  const about = siteData.about ?? { heading: '', intro: '', sections: [] };

  profileFile.textContent = SITE_PATH;
  setField(profileForm, 'name', siteData.name ?? '');
  setField(profileForm, 'role', siteData.role ?? '');
  setField(profileForm, 'location', siteData.location ?? '');
  setField(profileForm, 'email', siteData.email ?? '');
  setField(profileForm, 'url', siteData.url ?? '');
  setField(profileForm, 'tagline', siteData.tagline ?? '');
  setField(profileForm, 'description', siteData.description ?? '');
  setField(profileForm, 'footerNote', siteData.footerNote ?? '');
  setField(profileForm, 'github', socialHref('github'));
  setField(profileForm, 'linkedin', socialHref('linkedin'));
  setField(profileForm, 'aboutHeading', about.heading);
  setField(profileForm, 'aboutIntro', about.intro);

  aboutSections.replaceChildren();
  for (const section of about.sections ?? []) addSectionRow(section);

  profileForm.hidden = false;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function readProfileForm(): ProfileDraft | null {
  const name = getField(profileForm, 'name').trim();
  const role = getField(profileForm, 'role').trim();
  const location = getField(profileForm, 'location').trim();
  const email = getField(profileForm, 'email').trim();
  const url = getField(profileForm, 'url').trim();
  const github = getField(profileForm, 'github').trim();
  const linkedin = getField(profileForm, 'linkedin').trim();
  const aboutHeading = getField(profileForm, 'aboutHeading').trim();
  const sections = collectSections();

  if (!name || !role || !location || !aboutHeading) {
    toast('Name, role, location, and About heading are required', true);
    return null;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast('Enter a valid email address', true);
    return null;
  }
  if (!isHttpUrl(url)) {
    toast('Site URL must be a full http(s) URL', true);
    return null;
  }
  if (!isHttpUrl(github)) {
    toast('GitHub URL must be a full http(s) URL', true);
    return null;
  }
  if (!isHttpUrl(linkedin)) {
    toast('LinkedIn URL must be a full http(s) URL', true);
    return null;
  }
  if (sections.some((section) => !section.heading)) {
    toast('Every About section needs a heading', true);
    return null;
  }

  return {
    name,
    role,
    location,
    tagline: getField(profileForm, 'tagline').trim(),
    description: getField(profileForm, 'description').trim(),
    email,
    url,
    footerNote: getField(profileForm, 'footerNote').trim(),
    github,
    linkedin,
    about: {
      heading: aboutHeading,
      intro: getField(profileForm, 'aboutIntro').trim(),
      sections,
    },
  };
}

function readProjectForm(): Project | null {
  const title = getField(projectForm, 'title').trim();
  const category = getField(projectForm, 'category').trim();
  const description = getField(projectForm, 'description').trim();
  const year = Number(getField(projectForm, 'year'));
  const order = Number(getField(projectForm, 'order'));

  if (!title || !category || !description) {
    toast('Title, category, and description are required', true);
    return null;
  }
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    toast('Year must be a whole number between 2000 and 2100', true);
    return null;
  }
  if (!Number.isInteger(order) || order < 0) {
    toast('Order must be a whole number of 0 or more', true);
    return null;
  }

  return {
    id: editingProjectId ?? '',
    title,
    year,
    category,
    href: getField(projectForm, 'href').trim() || '#',
    description,
    colors: [getField(projectForm, 'color1'), getField(projectForm, 'color2')],
    order,
  };
}

function readPostForm(): Post | null {
  const title = getField(postForm, 'title').trim();
  const category = getField(postForm, 'category').trim();
  const excerpt = getField(postForm, 'excerpt').trim();
  const date = getField(postForm, 'date').slice(0, 10);

  if (!title || !category || !excerpt) {
    toast('Title, category, and excerpt are required', true);
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    toast('Choose a valid date', true);
    return null;
  }

  return {
    id: editingPostId ?? '',
    title,
    date,
    category,
    excerpt,
    body: getField(postForm, 'body'),
  };
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

function serializePost(post: Post): string {
  return [
    '---',
    `title: ${yamlString(post.title)}`,
    `date: ${post.date}`,
    `category: ${yamlString(post.category)}`,
    `excerpt: ${yamlString(post.excerpt)}`,
    '---',
    '',
    post.body.trim(),
    '',
  ].join('\n');
}

async function saveProject(): Promise<void> {
  const data = readProjectForm();
  if (!data) return;

  const current = editingProjectId;
  const taken = new Set(projects.map((project) => project.id));
  const id = current ?? uniqueId(slugify(data.title), taken);
  const payload = {
    title: data.title,
    year: data.year,
    category: data.category,
    href: data.href,
    description: data.description,
    colors: data.colors,
    order: data.order,
  };

  try {
    await localRequest('save', {
      kind: 'project',
      id,
      content: `${JSON.stringify(payload, null, 2)}\n`,
    });
    editingProjectId = id;
    await loadAll();
    const saved = projects.find((project) => project.id === id);
    if (saved) openProject(saved);
    toast('Saved to disk — commit with Git when ready');
  } catch (error) {
    toast(`Save failed: ${errorMessage(error)}`, true);
  }
}

async function savePost(): Promise<void> {
  const data = readPostForm();
  if (!data) return;

  const current = editingPostId;
  const taken = new Set(posts.map((post) => post.id));
  const id = current ?? uniqueId(slugify(data.title), taken);

  try {
    await localRequest('save', {
      kind: 'post',
      id,
      content: serializePost({ ...data, id }),
    });
    editingPostId = id;
    await loadAll();
    const saved = posts.find((post) => post.id === id);
    if (saved) openPost(saved);
    toast('Saved to disk — commit with Git when ready');
  } catch (error) {
    toast(`Save failed: ${errorMessage(error)}`, true);
  }
}

async function saveProfile(): Promise<void> {
  if (!siteData) {
    toast('Profile is not loaded yet', true);
    return;
  }

  const draft = readProfileForm();
  if (!draft) return;

  const socials = (siteData.socials ?? []).map((social) => ({ ...social }));
  const setSocial = (key: SocialKey, label: string, href: string) => {
    const existing = socials.find((social) => social.key === key);
    if (existing) {
      existing.href = href;
    } else {
      socials.push({ key, label, href });
    }
  };
  setSocial('github', 'GitHub', draft.github);
  setSocial('linkedin', 'LinkedIn', draft.linkedin);
  setSocial('mail', 'Email', `mailto:${draft.email}`);

  const next: SiteData = {
    ...siteData,
    name: draft.name,
    role: draft.role,
    location: draft.location,
    tagline: draft.tagline,
    description: draft.description,
    email: draft.email,
    url: draft.url,
    footerNote: draft.footerNote,
    socials,
    about: draft.about,
  };

  try {
    await localRequest('save', {
      kind: 'site',
      content: `${JSON.stringify(next, null, 2)}\n`,
    });
    await loadAll();
    toast('Saved to disk — commit with Git when ready');
  } catch (error) {
    toast(`Save failed: ${errorMessage(error)}`, true);
  }
}

async function deleteProject(): Promise<void> {
  if (!editingProjectId) return;
  const project = projects.find((item) => item.id === editingProjectId);
  if (!project) return;
  if (!confirm(`Delete ${PROJECTS_DIR}/${project.id}.json?`)) return;

  try {
    await localRequest('delete', { kind: 'project', id: project.id });
    editingProjectId = null;
    projectForm.hidden = true;
    await loadAll();
    toast('Project deleted');
  } catch (error) {
    toast(`Delete failed: ${errorMessage(error)}`, true);
  }
}

async function deletePost(): Promise<void> {
  if (!editingPostId) return;
  const post = posts.find((item) => item.id === editingPostId);
  if (!post) return;
  if (!confirm(`Delete ${WRITING_DIR}/${post.id}.md?`)) return;

  try {
    await localRequest('delete', { kind: 'post', id: post.id });
    editingPostId = null;
    postForm.hidden = true;
    await loadAll();
    toast('Post deleted');
  } catch (error) {
    toast(`Delete failed: ${errorMessage(error)}`, true);
  }
}

async function uploadFiles(files: FileList | File[]): Promise<void> {
  const list = Array.from(files).filter((file) => file.type.startsWith('image/'));
  if (list.length === 0) {
    toast('Choose image files to upload', true);
    return;
  }

  try {
    for (const file of list) {
      const dot = file.name.lastIndexOf('.');
      const base = slugify(dot > 0 ? file.name.slice(0, dot) : file.name) || 'image';
      const ext =
        dot > 0
          ? file.name.slice(dot).toLowerCase()
          : file.type === 'image/png'
            ? '.png'
            : file.type === 'image/jpeg'
              ? '.jpg'
              : file.type === 'image/webp'
                ? '.webp'
                : '.img';

      let name = `${base}${ext}`;
      let n = 2;
      while (uploads.some((upload) => upload.name === name)) {
        name = `${base}-${n++}${ext}`;
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      await localRequest('upload', { name, data: encodeBase64(bytes) });
      uploads.push({ name, url: '' });
      toast(`Saved ${UPLOADS_DIR}/${name} to disk`);
    }

    await loadAll();
  } catch (error) {
    toast(`Upload failed: ${errorMessage(error)}`, true);
  }
}

async function loadAll(): Promise<void> {
  const data = await localRequest<ContentResponse>('content');
  projects = parseProjects(data.projects);
  posts = parsePosts(data.posts);
  uploads = data.uploads.map((upload) => ({
    name: upload.name,
    url: upload.url,
  }));
  siteData = JSON.parse(data.site) as SiteData;

  renderProfile();
  renderProjects();
  renderPosts();
  renderUploads();
}

function selectTab(name: string): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('.tab')) {
    const active = button.dataset.tab === name;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  }
  for (const panel of document.querySelectorAll<HTMLElement>('[data-panel]')) {
    panel.hidden = panel.dataset.panel !== name;
  }
}

refreshBtn.addEventListener('click', async () => {
  try {
    await loadAll();
    toast('Reloaded from disk');
  } catch (error) {
    toast(`Could not reload: ${errorMessage(error)}`, true);
  }
});

document.querySelector('#new-project')?.addEventListener('click', newProject);
document.querySelector('#new-post')?.addEventListener('click', newPost);
profileForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveProfile();
});
addSectionBtn.addEventListener('click', () => addSectionRow());
projectForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveProject();
});
postForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void savePost();
});
document.querySelector('#delete-project')?.addEventListener('click', () => void deleteProject());
document.querySelector('#delete-post')?.addEventListener('click', () => void deletePost());
document.querySelector('[data-cancel-project]')?.addEventListener('click', () => {
  editingProjectId = null;
  projectForm.hidden = true;
  renderProjects();
});
document.querySelector('[data-cancel-post]')?.addEventListener('click', () => {
  editingPostId = null;
  postForm.hidden = true;
  renderPosts();
});

for (const button of document.querySelectorAll<HTMLButtonElement>('.tab')) {
  button.addEventListener('click', () => selectTab(button.dataset.tab ?? 'projects'));
}

uploadButton.addEventListener('click', () => uploadInput.click());
uploadInput.addEventListener('change', () => {
  if (uploadInput.files) void uploadFiles(uploadInput.files);
  uploadInput.value = '';
});

dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('is-over');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-over'));
dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropzone.classList.remove('is-over');
  if (event.dataTransfer?.files) void uploadFiles(event.dataTransfer.files);
});

window.addEventListener('dragover', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
window.addEventListener('drop', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});

async function init(): Promise<void> {
  try {
    await loadAll();
    connectionEl.textContent = 'Editing local files';
    localBar.hidden = false;
    workspace.hidden = false;
  } catch {
    localError.hidden = false;
    connectionEl.textContent = 'Local editor unavailable';
  }
}

void init();
