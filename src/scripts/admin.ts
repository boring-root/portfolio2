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
  handle: FileSystemFileHandle;
  url: string;
}

const PROJECTS_DIR = ['src', 'content', 'projects'];
const WRITING_DIR = ['src', 'content', 'writing'];
const UPLOADS_DIR = ['public', 'images', 'uploads'];

const projectForm = document.querySelector<HTMLFormElement>('#project-form')!;
const postForm = document.querySelector<HTMLFormElement>('#post-form')!;
const projectsList = document.querySelector<HTMLUListElement>('#projects-list')!;
const postsList = document.querySelector<HTMLUListElement>('#posts-list')!;
const projectsEmpty = document.querySelector<HTMLElement>('#projects-empty')!;
const postsEmpty = document.querySelector<HTMLElement>('#posts-empty')!;
const uploadsGrid = document.querySelector<HTMLElement>('#uploads-grid')!;
const uploadsEmpty = document.querySelector<HTMLElement>('#uploads-empty')!;
const workspace = document.querySelector<HTMLElement>('#workspace')!;
const connectBtn = document.querySelector<HTMLButtonElement>('#connect')!;
const refreshBtn = document.querySelector<HTMLButtonElement>('#refresh')!;
const connectionEl = document.querySelector<HTMLElement>('#connection')!;
const hintEl = document.querySelector<HTMLElement>('#hint')!;
const statusEl = document.querySelector<HTMLElement>('#status')!;
const countProjects = document.querySelector<HTMLElement>('#count-projects')!;
const countWriting = document.querySelector<HTMLElement>('#count-writing')!;
const countUploads = document.querySelector<HTMLElement>('#count-uploads')!;
const projectFile = document.querySelector<HTMLElement>('#project-file')!;
const postFile = document.querySelector<HTMLElement>('#post-file')!;
const projectFormTitle = document.querySelector<HTMLElement>('#project-form-title')!;
const postFormTitle = document.querySelector<HTMLElement>('#post-form-title')!;
const uploadInput = document.querySelector<HTMLInputElement>('#upload-input')!;
const uploadButton = document.querySelector<HTMLButtonElement>('#upload-button')!;
const dropzone = document.querySelector<HTMLElement>('#dropzone')!;

let root: FileSystemDirectoryHandle | null = null;
let savedRoot: FileSystemDirectoryHandle | null = null;
let projects: Project[] = [];
let posts: Post[] = [];
let uploads: Upload[] = [];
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
  }, 4000);
}

function setConnection(text: string): void {
  connectionEl.textContent = text;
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

async function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('portfolio-admin', 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('handles')) {
        req.result.createObjectStore('handles');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('handles', 'readonly').objectStore('handles').get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readwrite');
    tx.objectStore('handles').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getDirectory(
  base: FileSystemDirectoryHandle,
  parts: string[],
  create = false,
): Promise<FileSystemDirectoryHandle> {
  let dir = base;
  for (const part of parts) {
    dir = await dir.getDirectoryHandle(part, { create });
  }
  return dir;
}

async function getFileByPath(
  base: FileSystemDirectoryHandle,
  path: string,
): Promise<FileSystemFileHandle> {
  const parts = path.split('/');
  const name = parts.pop()!;
  const dir = await getDirectory(base, parts);
  return dir.getFileHandle(name);
}

async function writeText(path: string, text: string): Promise<void> {
  if (!root) return;
  const parts = path.split('/');
  const name = parts.pop()!;
  const dir = await getDirectory(root, parts, true);
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

async function writeBlob(path: string, blob: Blob): Promise<void> {
  if (!root) return;
  const parts = path.split('/');
  const name = parts.pop()!;
  const dir = await getDirectory(root, parts, true);
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function deleteFile(path: string): Promise<void> {
  if (!root) return;
  const parts = path.split('/');
  const name = parts.pop()!;
  const dir = await getDirectory(root, parts);
  await dir.removeEntry(name);
}

async function looksLikeProjectRoot(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    await getDirectory(handle, PROJECTS_DIR);
    await getDirectory(handle, WRITING_DIR);
    return true;
  } catch {
    return false;
  }
}

async function ensurePermission(
  handle: FileSystemDirectoryHandle,
): Promise<boolean> {
  const options: FileSystemPermissionMode = 'readwrite';
  if ((await handle.queryPermission({ mode: options })) === 'granted') return true;
  return (await handle.requestPermission({ mode: options })) === 'granted';
}

async function readProjects(): Promise<Project[]> {
  if (!root) return [];
  const dir = await getDirectory(root, PROJECTS_DIR);
  const found: Project[] = [];
  for await (const [name, handle] of (dir as any).entries()) {
    if (handle.kind !== 'file' || !name.endsWith('.json')) continue;
    try {
      const raw = await (await (handle as FileSystemFileHandle).getFile()).text();
      const data = JSON.parse(raw) as Omit<Project, 'id'>;
      found.push({ id: name.replace(/\.json$/, ''), ...data });
    } catch {
      // Ignore malformed files; they will not appear in the list.
    }
  }
  return found.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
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

async function readPosts(): Promise<Post[]> {
  if (!root) return [];
  const dir = await getDirectory(root, WRITING_DIR);
  const found: Post[] = [];
  for await (const [name, handle] of (dir as any).entries()) {
    if (handle.kind !== 'file' || !name.endsWith('.md')) continue;
    try {
      const raw = await (await (handle as FileSystemFileHandle).getFile()).text();
      const post = parsePost(name.replace(/\.md$/, ''), raw);
      if (post) found.push(post);
    } catch {
      // Ignore unreadable files.
    }
  }
  return found.sort((a, b) => b.date.localeCompare(a.date));
}

function revokeUploadUrls(): void {
  for (const upload of uploads) URL.revokeObjectURL(upload.url);
  uploads = [];
}

async function readUploads(): Promise<void> {
  revokeUploadUrls();
  if (!root) {
    renderUploads();
    return;
  }
  const dir = await getDirectory(root, UPLOADS_DIR, true);
  for await (const [name, handle] of (dir as any).entries()) {
    if (handle.kind !== 'file' || name === '.gitkeep') continue;
    const file = await (handle as FileSystemFileHandle).getFile();
    if (!file.type.startsWith('image/')) continue;
    uploads.push({
      name,
      handle: handle as FileSystemFileHandle,
      url: URL.createObjectURL(file),
    });
  }
  uploads.sort((a, b) => a.name.localeCompare(b.name));
  renderUploads();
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
        await deleteFile(`public/images/uploads/${upload.name}`);
        await readUploads();
        toast(`Deleted ${upload.name}`);
      } catch (error) {
        toast(`Delete failed: ${String(error)}`, true);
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
  projectFile.textContent = `src/content/projects/${project.id}.json`;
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
  setField(projectForm, 'title', '');
  (projectForm.elements.namedItem('title') as HTMLInputElement | null)?.focus();
}

function openPost(post: Post): void {
  editingPostId = post.id;
  postFormTitle.textContent = 'Edit post';
  postFile.textContent = `src/content/writing/${post.id}.md`;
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
    colors: [
      getField(projectForm, 'color1'),
      getField(projectForm, 'color2'),
    ],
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
  if (!root) return;
  const data = readProjectForm();
  if (!data) return;

  const taken = new Set(projects.map((p) => p.id));
  const id = editingProjectId ?? uniqueId(slugify(data.title), taken);
  const record: Project = { ...data, id };
  const path = `src/content/projects/${id}.json`;

  try {
    const { id: _id, ...fileData } = record;
    await writeText(path, `${JSON.stringify(fileData, null, 2)}\n`);
    editingProjectId = id;
    await loadAll();
    const saved = projects.find((p) => p.id === id);
    if (saved) openProject(saved);
    toast(`Saved ${path}`);
  } catch (error) {
    toast(`Save failed: ${String(error)}`, true);
  }
}

async function savePost(): Promise<void> {
  if (!root) return;
  const data = readPostForm();
  if (!data) return;

  const taken = new Set(posts.map((p) => p.id));
  const id = editingPostId ?? uniqueId(slugify(data.title), taken);
  const record: Post = { ...data, id };
  const path = `src/content/writing/${id}.md`;

  try {
    await writeText(path, serializePost(record));
    editingPostId = id;
    await loadAll();
    const saved = posts.find((p) => p.id === id);
    if (saved) openPost(saved);
    toast(`Saved ${path}`);
  } catch (error) {
    toast(`Save failed: ${String(error)}`, true);
  }
}

async function deleteProject(): Promise<void> {
  if (!root || !editingProjectId) return;
  if (!confirm(`Delete src/content/projects/${editingProjectId}.json?`)) return;
  try {
    await deleteFile(`src/content/projects/${editingProjectId}.json`);
    editingProjectId = null;
    projectForm.hidden = true;
    await loadAll();
    toast('Project deleted');
  } catch (error) {
    toast(`Delete failed: ${String(error)}`, true);
  }
}

async function deletePost(): Promise<void> {
  if (!root || !editingPostId) return;
  if (!confirm(`Delete src/content/writing/${editingPostId}.md?`)) return;
  try {
    await deleteFile(`src/content/writing/${editingPostId}.md`);
    editingPostId = null;
    postForm.hidden = true;
    await loadAll();
    toast('Post deleted');
  } catch (error) {
    toast(`Delete failed: ${String(error)}`, true);
  }
}

async function uploadFiles(files: FileList | File[]): Promise<void> {
  if (!root) return;
  const list = Array.from(files).filter((file) => file.type.startsWith('image/'));
  if (list.length === 0) {
    toast('Choose image files to upload', true);
    return;
  }

  try {
    const dir = await getDirectory(root, UPLOADS_DIR, true);
    const existing = new Set(uploads.map((u) => u.name));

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
      while (existing.has(name)) name = `${base}-${n++}${ext}`;

      const handle = await dir.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(file);
      await writable.close();
      existing.add(name);
      toast(`Uploaded /images/uploads/${name}`);
    }

    await readUploads();
  } catch (error) {
    toast(`Upload failed: ${String(error)}`, true);
  }
}

async function loadAll(): Promise<void> {
  if (!root) return;
  try {
    projects = await readProjects();
    posts = await readPosts();
    await readUploads();
    renderProjects();
    renderPosts();
  } catch (error) {
    toast(`Could not read the folder: ${String(error)}`, true);
  }
}

async function activate(handle: FileSystemDirectoryHandle): Promise<void> {
  if (!(await looksLikeProjectRoot(handle))) {
    setConnection('That folder is not the portfolio root');
    toast('Choose the folder that contains package.json and src/', true);
    return;
  }

  root = handle;
  savedRoot = handle;
  try {
    await idbSet('root', handle);
  } catch {
    // Persistence is best-effort; editing still works this session.
  }

  workspace.hidden = false;
  refreshBtn.hidden = false;
  connectBtn.textContent = 'Change folder';
  setConnection(`Connected to “${handle.name}”`);
  hintEl.hidden = true;
  await loadAll();
}

async function connect(): Promise<void> {
  if (!('showDirectoryPicker' in window)) {
    toast('This editor needs Chrome or Edge', true);
    return;
  }

  if (savedRoot && !root) {
    try {
      if (await ensurePermission(savedRoot)) {
        await activate(savedRoot);
        return;
      }
    } catch {
      // Fall through to the picker.
    }
  }

  try {
    const handle = (await (
      window as unknown as {
        showDirectoryPicker: (options: {
          id: string;
          mode: FileSystemPermissionMode;
        }) => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker({ id: 'portfolio-admin', mode: 'readwrite' }))!;
    if (!(await ensurePermission(handle))) {
      toast('Folder permission was not granted', true);
      return;
    }
    await activate(handle);
  } catch (error) {
    if ((error as DOMException).name !== 'AbortError') {
      toast(`Could not open the folder: ${String(error)}`, true);
    }
  }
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

connectBtn.addEventListener('click', () => void connect());
refreshBtn.addEventListener('click', async () => {
  await loadAll();
  toast('Reloaded from disk');
});

document.querySelector('#new-project')?.addEventListener('click', newProject);
document.querySelector('#new-post')?.addEventListener('click', newPost);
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

// Never let a stray drop navigate away from the editor.
window.addEventListener('dragover', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
window.addEventListener('drop', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});

async function init(): Promise<void> {
  if (!('showDirectoryPicker' in window)) {
    hintEl.textContent =
      'This editor needs Chrome or Edge. It saves files directly to your computer, with no account or login.';
    connectBtn.disabled = true;
    return;
  }

  try {
    const handle = await idbGet<FileSystemDirectoryHandle>('root');
    if (!handle) return;
    savedRoot = handle;
    if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') {
      await activate(handle);
    } else {
      setConnection('Folder remembered — reconnect to continue');
      connectBtn.textContent = 'Reconnect folder';
    }
  } catch {
    // No remembered folder; the welcome state is already shown.
  }
}

void init();
