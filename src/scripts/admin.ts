interface Project {
  id: string;
  title: string;
  year: number;
  category: string;
  href: string;
  description: string;
  colors: [string, string];
  image: string;
  tech: string[];
  order: number;
}

interface Credential {
  id: string;
  title: string;
  kind: 'certificate' | 'qualification';
  issuer: string;
  year: number;
  description: string;
  credentialUrl: string;
  file: string;
  order: number;
}

interface Upload {
  name: string;
  url: string;
}

type SocialKey = 'github' | 'linkedin' | 'hackerrank' | 'mail';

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
  hackerrank: string;
  about: {
    heading: string;
    intro: string;
    sections: AboutSection[];
  };
}

interface ContentResponse {
  projects: { id: string; text: string }[];
  credentials: { id: string; text: string }[];
  uploads: { name: string; url: string }[];
  documents: { name: string; url: string }[];
  site: string;
}

const PROJECTS_DIR = 'src/content/projects';
const CREDENTIALS_DIR = 'src/content/credentials';
const UPLOADS_DIR = 'public/images/uploads';
const DOCUMENTS_DIR = 'public/documents/uploads';
const SITE_PATH = 'src/data/site.json';

const localError = document.querySelector<HTMLElement>('#local-error')!;
const localBar = document.querySelector<HTMLElement>('#local-bar')!;
const connectionEl = document.querySelector<HTMLElement>('#connection')!;
const refreshBtn = document.querySelector<HTMLButtonElement>('#refresh')!;

const projectForm = document.querySelector<HTMLFormElement>('#project-form')!;
const credentialForm = document.querySelector<HTMLFormElement>('#credential-form')!;
const profileForm = document.querySelector<HTMLFormElement>('#profile-form')!;
const projectsList = document.querySelector<HTMLUListElement>('#projects-list')!;
const credentialsList = document.querySelector<HTMLUListElement>('#credentials-list')!;
const projectsEmpty = document.querySelector<HTMLElement>('#projects-empty')!;
const credentialsEmpty = document.querySelector<HTMLElement>('#credentials-empty')!;
const uploadsGrid = document.querySelector<HTMLElement>('#uploads-grid')!;
const uploadsEmpty = document.querySelector<HTMLElement>('#uploads-empty')!;
const workspace = document.querySelector<HTMLElement>('#workspace')!;
const statusEl = document.querySelector<HTMLElement>('#status')!;
const countProjects = document.querySelector<HTMLElement>('#count-projects')!;
const countCredentials = document.querySelector<HTMLElement>('#count-credentials')!;
const countUploads = document.querySelector<HTMLElement>('#count-uploads')!;
const projectFile = document.querySelector<HTMLElement>('#project-file')!;
const credentialFile = document.querySelector<HTMLElement>('#credential-file')!;
const projectFormTitle = document.querySelector<HTMLElement>('#project-form-title')!;
const credentialFormTitle = document.querySelector<HTMLElement>('#credential-form-title')!;
const profileFile = document.querySelector<HTMLElement>('#profile-file')!;
const aboutSections = document.querySelector<HTMLElement>('#about-sections')!;
const addSectionBtn = document.querySelector<HTMLButtonElement>('#add-section')!;
const uploadInput = document.querySelector<HTMLInputElement>('#upload-input')!;
const uploadButton = document.querySelector<HTMLButtonElement>('#upload-button')!;
const dropzone = document.querySelector<HTMLElement>('#dropzone')!;
const credentialUploadInput = document.querySelector<HTMLInputElement>('#credential-upload-input')!;
const credentialUploadStatus = document.querySelector<HTMLElement>('#credential-upload-status')!;
const credentialCurrent = document.querySelector<HTMLElement>('#credential-current')!;
const projectUploadInput = document.querySelector<HTMLInputElement>('#project-upload-input')!;
const projectUploadStatus = document.querySelector<HTMLElement>('#project-upload-status')!;
const projectCurrent = document.querySelector<HTMLElement>('#project-current')!;
const projectImageSelect = document.querySelector<HTMLSelectElement>('#project-image-select')!;

let projects: Project[] = [];
let credentials: Credential[] = [];
let uploads: Upload[] = [];
let documents: Upload[] = [];
let siteData: SiteData | null = null;
let editingProjectId: string | null = null;
let editingCredentialId: string | null = null;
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

function getField(form: HTMLFormElement, name: string): string {
  const el = form.elements.namedItem(name);
  return el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
    ? el.value
    : '';
}

function setField(form: HTMLFormElement, name: string, value: string): void {
  const el = form.elements.namedItem(name);
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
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

function parseProjects(entries: { id: string; text: string }[]): Project[] {
  const parsed = entries.map(({ id, text }) => {
    try {
      const data = JSON.parse(text) as Omit<Project, 'id'>;
      return {
        id,
        ...data,
        image: typeof data.image === 'string' ? data.image : '',
        tech: Array.isArray(data.tech)
          ? data.tech.filter((item): item is string => typeof item === 'string')
          : [],
      };
    } catch {
      return null;
    }
  });

  return parsed
    .filter((project): project is Project => project !== null)
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

function parseCredentials(entries: { id: string; text: string }[]): Credential[] {
  const parsed = entries.map(({ id, text }) => {
    try {
      const data = JSON.parse(text) as Omit<Credential, 'id'>;
      return { id, ...data };
    } catch {
      return null;
    }
  });

  return parsed
    .filter((credential): credential is Credential => credential !== null)
    .sort(
      (a, b) =>
        a.order - b.order ||
        b.year - a.year ||
        a.title.localeCompare(b.title),
    );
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

function renderCredentials(): void {
  credentialsList.replaceChildren();
  credentialsEmpty.hidden = credentials.length > 0;
  countCredentials.textContent = String(credentials.length);

  for (const credential of credentials) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item';
    if (credential.id === editingCredentialId) button.classList.add('is-active');

    const title = document.createElement('span');
    title.className = 'item-title';
    title.textContent = credential.title;

    const meta = document.createElement('span');
    meta.className = 'item-meta';
    const kind =
      credential.kind === 'certificate' ? 'Certificate' : 'Qualification';
    meta.textContent = `${credential.year} · ${kind} · ${credential.issuer}`;

    button.append(title, meta);
    button.addEventListener('click', () => openCredential(credential));
    li.append(button);
    credentialsList.append(li);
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
  setField(projectForm, 'tech', project.tech.join(', '));
  setField(projectForm, 'color1', project.colors[0]);
  setField(projectForm, 'color2', project.colors[1]);
  setField(projectForm, 'image', project.image);
  renderProjectImage();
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
  setField(projectForm, 'tech', '');
  setField(projectForm, 'image', '');
  renderProjectImage();
  setField(projectForm, 'color1', '#6ea8fe');
  setField(projectForm, 'color2', '#3b5bdb');
  projectForm.hidden = false;
  renderProjects();
  (projectForm.elements.namedItem('title') as HTMLInputElement | null)?.focus();
}

function isImageFile(file: string): boolean {
  return /\.(png|jpe?g|gif|webp|avif|svg)(?:\?|$)/i.test(file);
}

function renderFileReference(
  form: HTMLFormElement,
  current: HTMLElement,
  field: string,
  onDelete: (file: string) => Promise<void>,
  render: () => void,
  showThumbnail = false,
): void {
  const file = getField(form, field).trim();
  current.replaceChildren();
  current.hidden = !file;
  if (!file) return;

  if (showThumbnail && isImageFile(file)) {
    const thumb = document.createElement('img');
    thumb.src = file;
    thumb.alt = '';
    current.append(thumb);
  }

  const link = document.createElement('a');
  link.href = file;
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.textContent = file;

  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'btn small';
  clear.textContent = 'Remove reference';
  clear.addEventListener('click', () => {
    setField(form, field, '');
    render();
  });

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-danger small';
  remove.textContent = 'Delete file';
  remove.addEventListener('click', () => void onDelete(file));

  current.append(link, clear, remove);
}

function renderCredentialFile(): void {
  credentialUploadStatus.textContent = '';
  renderFileReference(
    credentialForm,
    credentialCurrent,
    'file',
    deleteCredentialFile,
    renderCredentialFile,
  );
}

function renderProjectImage(): void {
  const file = getField(projectForm, 'image').trim();
  projectUploadStatus.textContent = '';
  projectImageSelect.replaceChildren(new Option('Choose an image…', ''));
  for (const upload of uploads) {
    projectImageSelect.add(new Option(upload.name, `/images/uploads/${upload.name}`));
  }
  projectImageSelect.value = file;
  renderFileReference(
    projectForm,
    projectCurrent,
    'image',
    deleteProjectImage,
    renderProjectImage,
    true,
  );
}

function openCredential(credential: Credential): void {
  editingCredentialId = credential.id;
  credentialFormTitle.textContent = 'Edit credential';
  credentialFile.textContent = `${CREDENTIALS_DIR}/${credential.id}.json`;
  setField(credentialForm, 'kind', credential.kind);
  setField(credentialForm, 'title', credential.title);
  setField(credentialForm, 'issuer', credential.issuer);
  setField(credentialForm, 'year', String(credential.year));
  setField(credentialForm, 'order', String(credential.order));
  setField(credentialForm, 'credentialUrl', credential.credentialUrl);
  setField(credentialForm, 'description', credential.description);
  setField(credentialForm, 'file', credential.file);
  renderCredentialFile();
  credentialForm.hidden = false;
  renderCredentials();
  credentialForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function newCredential(): void {
  editingCredentialId = null;
  const nextOrder =
    credentials.reduce((max, credential) => Math.max(max, credential.order), -1) + 1;
  credentialFormTitle.textContent = 'New credential';
  credentialFile.textContent = 'The file name is created from the title.';
  credentialForm.reset();
  setField(credentialForm, 'kind', 'certificate');
  setField(credentialForm, 'year', String(new Date().getFullYear()));
  setField(credentialForm, 'order', String(nextOrder));
  setField(credentialForm, 'file', '');
  renderCredentialFile();
  credentialForm.hidden = false;
  renderCredentials();
  (credentialForm.elements.namedItem('title') as HTMLInputElement | null)?.focus();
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
  setField(profileForm, 'hackerrank', socialHref('hackerrank'));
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
  const hackerrank = getField(profileForm, 'hackerrank').trim();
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
  if (linkedin && !isHttpUrl(linkedin)) {
    toast('LinkedIn URL must be a full http(s) URL', true);
    return null;
  }
  if (hackerrank && !isHttpUrl(hackerrank)) {
    toast('HackerRank URL must be a full http(s) URL', true);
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
    hackerrank,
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

  const image = getField(projectForm, 'image').trim();
  if (image && !image.startsWith('/') && !isHttpUrl(image)) {
    toast('Preview image must be a site path or full http(s) URL', true);
    return null;
  }

  const tech = getField(projectForm, 'tech')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    id: editingProjectId ?? '',
    title,
    year,
    category,
    href: getField(projectForm, 'href').trim() || '#',
    description,
    colors: [getField(projectForm, 'color1'), getField(projectForm, 'color2')],
    image,
    tech,
    order,
  };
}

function readCredentialForm(): Credential | null {
  const title = getField(credentialForm, 'title').trim();
  const kind = getField(credentialForm, 'kind') as Credential['kind'];
  const issuer = getField(credentialForm, 'issuer').trim();
  const year = Number(getField(credentialForm, 'year'));
  const order = Number(getField(credentialForm, 'order'));
  const credentialUrl = getField(credentialForm, 'credentialUrl').trim();

  if (!title || !issuer) {
    toast('Title and issuer are required', true);
    return null;
  }
  if (kind !== 'certificate' && kind !== 'qualification') {
    toast('Choose a credential type', true);
    return null;
  }
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    toast('Year must be a whole number between 1900 and 2100', true);
    return null;
  }
  if (!Number.isInteger(order) || order < 0) {
    toast('Order must be a whole number of 0 or more', true);
    return null;
  }
  if (credentialUrl && !isHttpUrl(credentialUrl)) {
    toast('Verify URL must be a full http(s) URL', true);
    return null;
  }

  return {
    id: editingCredentialId ?? '',
    title,
    kind,
    issuer,
    year,
    description: getField(credentialForm, 'description').trim(),
    credentialUrl,
    file: getField(credentialForm, 'file').trim(),
    order,
  };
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
    image: data.image,
    tech: data.tech,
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

async function saveCredential(): Promise<void> {
  const data = readCredentialForm();
  if (!data) return;

  const current = editingCredentialId;
  const taken = new Set(credentials.map((credential) => credential.id));
  const id = current ?? uniqueId(slugify(data.title), taken);
  const payload = {
    title: data.title,
    kind: data.kind,
    issuer: data.issuer,
    year: data.year,
    description: data.description,
    credentialUrl: data.credentialUrl,
    file: data.file,
    order: data.order,
  };

  try {
    await localRequest('save', {
      kind: 'credential',
      id,
      content: `${JSON.stringify(payload, null, 2)}\n`,
    });
    editingCredentialId = id;
    await loadAll();
    const saved = credentials.find((credential) => credential.id === id);
    if (saved) openCredential(saved);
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
    const index = socials.findIndex((social) => social.key === key);
    if (!href) {
      if (index !== -1) socials.splice(index, 1);
      return;
    }
    if (index !== -1) {
      socials[index].href = href;
    } else {
      socials.push({ key, label, href });
    }
  };
  setSocial('github', 'GitHub', draft.github);
  setSocial('linkedin', 'LinkedIn', draft.linkedin);
  setSocial('hackerrank', 'HackerRank', draft.hackerrank);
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

async function deleteCredential(): Promise<void> {
  if (!editingCredentialId) return;
  const credential = credentials.find((item) => item.id === editingCredentialId);
  if (!credential) return;
  if (!confirm(`Delete ${CREDENTIALS_DIR}/${credential.id}.json?`)) return;

  try {
    await localRequest('delete', { kind: 'credential', id: credential.id });
    editingCredentialId = null;
    credentialForm.hidden = true;
    await loadAll();
    toast('Credential deleted');
  } catch (error) {
    toast(`Delete failed: ${errorMessage(error)}`, true);
  }
}

function fileInfo(file: string): { kind: 'upload' | 'document'; name: string } | null {
  const pathname = new URL(file, window.location.origin).pathname;
  const match = pathname.match(/^\/(images|documents)\/uploads\/([^/]+)$/);
  if (!match) return null;
  return {
    kind: match[1] === 'documents' ? 'document' : 'upload',
    name: decodeURIComponent(match[2]),
  };
}

async function deleteReferencedFile(
  file: string,
  form: HTMLFormElement,
  field: string,
  render: () => void,
): Promise<void> {
  const info = fileInfo(file);
  if (!info) {
    setField(form, field, '');
    render();
    return;
  }
  if (!confirm(`Delete ${file}?`)) return;

  try {
    await localRequest('delete', { kind: info.kind, id: info.name });
    if (info.kind === 'document') {
      documents = documents.filter((document) => document.name !== info.name);
    } else {
      uploads = uploads.filter((upload) => upload.name !== info.name);
    }
    setField(form, field, '');
    render();
    toast('File deleted');
  } catch (error) {
    toast(`Delete failed: ${errorMessage(error)}`, true);
  }
}

async function deleteCredentialFile(file: string): Promise<void> {
  await deleteReferencedFile(file, credentialForm, 'file', renderCredentialFile);
}

async function deleteProjectImage(file: string): Promise<void> {
  await deleteReferencedFile(file, projectForm, 'image', renderProjectImage);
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

async function uploadCredentialFile(file: File): Promise<void> {
  const dot = file.name.lastIndexOf('.');
  const givenExt = dot > 0 ? file.name.slice(dot).toLowerCase() : '';
  const isPdf = file.type === 'application/pdf' || givenExt === '.pdf';
  const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg'];
  let ext = givenExt;

  if (isPdf) {
    ext = '.pdf';
  } else if (!imageExts.includes(ext)) {
    ext =
      file.type === 'image/png'
        ? '.png'
        : file.type === 'image/jpeg'
          ? '.jpg'
          : file.type === 'image/webp'
            ? '.webp'
            : file.type === 'image/gif'
              ? '.gif'
              : file.type === 'image/avif'
                ? '.avif'
                : file.type === 'image/svg+xml'
                  ? '.svg'
                  : '';
  }

  if (!isPdf && !ext) {
    toast('Choose an image or PDF file', true);
    return;
  }

  const base =
    slugify(dot > 0 ? file.name.slice(0, dot) : file.name) || 'certificate';
  const bucket = isPdf ? documents : uploads;
  let name = `${base}${ext}`;
  let n = 2;
  while (bucket.some((item) => item.name === name)) {
    name = `${base}-${n++}${ext}`;
  }

  credentialUploadStatus.textContent = 'Uploading…';
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await localRequest<{ url: string }>('upload', {
      kind: isPdf ? 'document' : 'image',
      name,
      data: encodeBase64(bytes),
    });
    bucket.push({ name, url: result.url });
    setField(credentialForm, 'file', result.url);
    renderCredentialFile();
    credentialUploadStatus.textContent = `Uploaded ${name}`;
    toast(`Saved ${isPdf ? DOCUMENTS_DIR : UPLOADS_DIR}/${name} to disk`);
  } catch (error) {
    credentialUploadStatus.textContent = '';
    toast(`Upload failed: ${errorMessage(error)}`, true);
  }
}

async function uploadProjectImage(file: File): Promise<void> {
  const dot = file.name.lastIndexOf('.');
  const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg'];
  let ext = dot > 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!imageExts.includes(ext)) {
    ext =
      file.type === 'image/png'
        ? '.png'
        : file.type === 'image/jpeg'
          ? '.jpg'
          : file.type === 'image/webp'
            ? '.webp'
            : file.type === 'image/gif'
              ? '.gif'
              : file.type === 'image/avif'
                ? '.avif'
                : file.type === 'image/svg+xml'
                  ? '.svg'
                  : '';
  }

  if (!ext) {
    toast('Choose an image file', true);
    return;
  }

  const base = slugify(dot > 0 ? file.name.slice(0, dot) : file.name) || 'preview';
  let name = `${base}${ext}`;
  let n = 2;
  while (uploads.some((upload) => upload.name === name)) {
    name = `${base}-${n++}${ext}`;
  }

  projectUploadStatus.textContent = 'Uploading…';
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await localRequest<{ url: string }>('upload', {
      kind: 'image',
      name,
      data: encodeBase64(bytes),
    });
    uploads.push({ name, url: result.url });
    setField(projectForm, 'image', result.url);
    renderProjectImage();
    projectUploadStatus.textContent = `Uploaded ${name}`;
    toast(`Saved ${UPLOADS_DIR}/${name} to disk`);
  } catch (error) {
    projectUploadStatus.textContent = '';
    toast(`Upload failed: ${errorMessage(error)}`, true);
  }
}

async function loadAll(): Promise<void> {
  const data = await localRequest<ContentResponse>('content');
  projects = parseProjects(data.projects);
  credentials = parseCredentials(data.credentials);
  uploads = data.uploads.map((upload) => ({
    name: upload.name,
    url: upload.url,
  }));
  documents = data.documents.map((document) => ({
    name: document.name,
    url: document.url,
  }));
  siteData = JSON.parse(data.site) as SiteData;

  renderProfile();
  renderProjects();
  renderCredentials();
  renderUploads();
  if (!projectForm.hidden) renderProjectImage();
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
document.querySelector('#new-credential')?.addEventListener('click', newCredential);
profileForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveProfile();
});
addSectionBtn.addEventListener('click', () => addSectionRow());
projectForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveProject();
});
credentialForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveCredential();
});
document.querySelector('#delete-project')?.addEventListener('click', () => void deleteProject());
document.querySelector('#delete-credential')?.addEventListener('click', () => void deleteCredential());
document.querySelector('[data-cancel-project]')?.addEventListener('click', () => {
  editingProjectId = null;
  projectForm.hidden = true;
  renderProjects();
});
document.querySelector('[data-cancel-credential]')?.addEventListener('click', () => {
  editingCredentialId = null;
  credentialForm.hidden = true;
  renderCredentials();
});
credentialUploadInput.addEventListener('change', () => {
  const file = credentialUploadInput.files?.[0];
  if (file) void uploadCredentialFile(file);
  credentialUploadInput.value = '';
});
projectUploadInput.addEventListener('change', () => {
  const file = projectUploadInput.files?.[0];
  if (file) void uploadProjectImage(file);
  projectUploadInput.value = '';
});
projectImageSelect.addEventListener('change', () => {
  setField(projectForm, 'image', projectImageSelect.value);
  renderProjectImage();
  if (projectImageSelect.value) {
    projectUploadStatus.textContent = `Selected ${projectImageSelect.selectedOptions[0]?.textContent ?? ''}`;
  }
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
  } catch (error) {
    localError.hidden = false;
    connectionEl.textContent = 'Local editor unavailable';
  }
}

void init();
