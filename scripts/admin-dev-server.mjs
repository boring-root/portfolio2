import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

const ROOT = process.env.PORTFOLIO_ADMIN_ROOT
  ? path.resolve(process.env.PORTFOLIO_ADMIN_ROOT)
  : DEFAULT_ROOT;

const PROJECTS = path.join(ROOT, 'src/content/projects');
const CREDENTIALS = path.join(ROOT, 'src/content/credentials');
const UPLOADS = path.join(ROOT, 'public/images/uploads');
const DOCUMENTS = path.join(ROOT, 'public/documents/uploads');
const SITE = path.join(ROOT, 'src/data/site.json');

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_RE = /^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|gif|webp|avif|svg)$/i;
const PDF_RE = /^[a-z0-9][a-z0-9._-]*\.pdf$/i;
const MAX_BODY = 15 * 1024 * 1024;
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Request is too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.length) return {};
  return JSON.parse(raw.toString('utf8'));
}

function projectPath(id) {
  if (!ID_RE.test(id)) throw new Error('Invalid project id');
  return path.join(PROJECTS, `${id}.json`);
}

function credentialPath(id) {
  if (!ID_RE.test(id)) throw new Error('Invalid credential id');
  return path.join(CREDENTIALS, `${id}.json`);
}

function uploadPath(name, kind = 'image') {
  if (kind === 'document') {
    if (!PDF_RE.test(name)) throw new Error('Invalid document name');
    return path.join(DOCUMENTS, name);
  }
  if (!IMAGE_RE.test(name)) throw new Error('Invalid image name');
  return path.join(UPLOADS, name);
}

async function readText(file, fallback = null) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== null) return fallback;
    throw error;
  }
}

async function listFiles(dir, extension) {
  const names = await fs.readdir(dir).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });

  return names
    .filter((name) => name.endsWith(extension))
    .sort()
    .map((name) => name.slice(0, -extension.length))
    .filter((id) => ID_RE.test(id));
}

async function listProjects() {
  const ids = await listFiles(PROJECTS, '.json');
  return Promise.all(
    ids.map(async (id) => ({
      id,
      text: await readText(path.join(PROJECTS, `${id}.json`), ''),
    })),
  );
}

async function listCredentials() {
  const ids = await listFiles(CREDENTIALS, '.json');
  return Promise.all(
    ids.map(async (id) => ({
      id,
      text: await readText(path.join(CREDENTIALS, `${id}.json`), ''),
    })),
  );
}

async function listFilesIn(dir, urlBase, matcher) {
  const names = await fs.readdir(dir).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });

  const files = await Promise.all(
    names
      .filter((name) => name !== '.gitkeep' && matcher.test(name))
      .map(async (name) => {
        const stat = await fs.stat(path.join(dir, name));
        return {
          name,
          url: `${urlBase}/${encodeURIComponent(name)}?v=${Math.round(stat.mtimeMs)}`,
        };
      }),
  );

  return files.sort((a, b) => a.name.localeCompare(b.name));
}

const listUploads = () => listFilesIn(UPLOADS, '/images/uploads', IMAGE_RE);
const listDocuments = () => listFilesIn(DOCUMENTS, '/documents/uploads', PDF_RE);

async function readContent() {
  return {
    projects: await listProjects(),
    credentials: await listCredentials(),
    uploads: await listUploads(),
    documents: await listDocuments(),
    site: await readText(SITE),
  };
}

async function saveContent(body) {
  const { kind, id, content } = body;
  if (typeof content !== 'string') throw new Error('Missing content');

  if (kind === 'site') {
    JSON.parse(content);
    await fs.mkdir(path.dirname(SITE), { recursive: true });
    await fs.writeFile(SITE, content, 'utf8');
    return;
  }

  if (kind === 'project') {
    JSON.parse(content);
    await fs.mkdir(PROJECTS, { recursive: true });
    await fs.writeFile(projectPath(id), content, 'utf8');
    return;
  }

  if (kind === 'credential') {
    JSON.parse(content);
    await fs.mkdir(CREDENTIALS, { recursive: true });
    await fs.writeFile(credentialPath(id), content, 'utf8');
    return;
  }

  throw new Error('Unknown content kind');
}

async function deleteContent(body) {
  const { kind, id } = body;

  if (kind === 'project') {
    await fs.rm(projectPath(id), { force: false });
    return;
  }
  if (kind === 'credential') {
    await fs.rm(credentialPath(id), { force: false });
    return;
  }
  if (kind === 'upload') {
    await fs.rm(uploadPath(id, 'image'), { force: false });
    return;
  }
  if (kind === 'document') {
    await fs.rm(uploadPath(id, 'document'), { force: false });
    return;
  }

  throw new Error('Unknown content kind');
}

async function uploadFile(body) {
  const { name, data, kind = 'image' } = body;
  if (typeof data !== 'string') throw new Error('Missing file data');
  if (kind !== 'image' && kind !== 'document') throw new Error('Unknown file kind');

  const file = uploadPath(name, kind);
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length === 0) throw new Error('File is empty');
  if (bytes.length > MAX_BODY) throw new Error('File is too large');

  const dir = kind === 'document' ? DOCUMENTS : UPLOADS;
  const urlBase = kind === 'document' ? '/documents/uploads' : '/images/uploads';
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file, bytes);
  return `${urlBase}/${encodeURIComponent(name)}`;
}

export function localAdmin() {
  return {
    name: 'portfolio-local-admin',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (!url.pathname.startsWith('/__admin/')) {
          next();
          return;
        }

        const remote = req.socket.remoteAddress ?? '';
        if (!LOOPBACK.has(remote)) {
          send(res, 403, { error: 'The local editor is only available on this machine' });
          return;
        }

        try {
          if (req.method === 'GET' && url.pathname === '/__admin/content') {
            send(res, 200, await readContent());
            return;
          }

          if (req.method === 'POST' && url.pathname === '/__admin/save') {
            await saveContent(await readJson(req));
            send(res, 200, { ok: true });
            return;
          }

          if (req.method === 'POST' && url.pathname === '/__admin/delete') {
            await deleteContent(await readJson(req));
            send(res, 200, { ok: true });
            return;
          }

          if (req.method === 'POST' && url.pathname === '/__admin/upload') {
            const fileUrl = await uploadFile(await readJson(req));
            send(res, 200, { ok: true, url: fileUrl });
            return;
          }

          send(res, 404, { error: 'Not found' });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Request failed';
          const status = error.code === 'ENOENT' ? 404 : 400;
          send(res, status, { error: message });
        }
      });
    },
  };
}
