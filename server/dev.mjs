import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { limits } from '../src/app/workspace/document.ts';

const seed = JSON.parse(await readFile(new URL('./seed.json', import.meta.url), 'utf8'));
const directory = new URL('../.draft-data/', import.meta.url);
await mkdir(directory, { recursive: true });

async function readDocument(item) {
  try {
    return JSON.parse(await readFile(new URL(item.id + '.json', directory), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { ...item, revision: 1 };
  }
}

function validText(value, limit, required = true) {
  return typeof value === 'string' && (!required || !!value.trim()) && value.length <= limit;
}

function validRows(rows, maximum, validRow) {
  return (
    Array.isArray(rows) &&
    rows.length <= maximum &&
    rows.every(
      (row) => row && validText(row.id, 100) && validText(row.label, limits.label) && validRow(row),
    ) &&
    new Set(rows.map((row) => row.id)).size === rows.length
  );
}

function validContent(content) {
  return (
    validText(content?.metadata?.title, limits.title) &&
    validText(content?.metadata?.team?.owner, limits.owner) &&
    validText(content?.brief?.summary, limits.summary) &&
    validText(content?.brief?.body, limits.body) &&
    validText(content?.brief?.audience?.primary, limits.audience, false) &&
    validRows(content?.delivery?.milestones, limits.milestones, (milestone) =>
      validRows(milestone.tasks, limits.tasks, (task) => typeof task.done === 'boolean'),
    )
  );
}

let writes = Promise.resolve();
const api = createServer(async (req, res) => {
  function send(status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  }
  try {
    const item = seed.find((item) => req.url === '/api/documents/' + item.id);
    if (!item) return send(404, {});
    if (req.method === 'GET') return send(200, await readDocument(item));
    if (req.method !== 'PUT') return send(405, {});
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1000000) return send(413, {});
    }
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return send(400, {});
    }
    const content = payload?.content;
    if (!validContent(content)) return send(422, {});
    const update = writes.then(async () => {
      const current = await readDocument(item);
      if (payload.revision !== current.revision) return send(409, {});
      const next = { ...current, content, revision: current.revision + 1 };
      const target = new URL(item.id + '.json', directory);
      const temporary = new URL(item.id + '.tmp', directory);
      await writeFile(temporary, JSON.stringify(next));
      await rename(temporary, target);
      send(200, next);
    });
    writes = update.catch(() => {});
    await update;
  } catch {
    send(500, {});
  }
});

api.listen(4317, '127.0.0.1', () => {
  const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
  const child = spawn(process.execPath, [cli, 'serve', ...process.argv.slice(2)], {
    stdio: 'inherit',
  });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
  child.on('exit', (code) => api.close(() => process.exit(code ?? 0)));
});
