import http from 'node:http';
import type { Config } from './config.ts';
import { dockerHealthy, execute } from './executor.ts';
import { ReplayCache, verifyRequest } from './hmac.ts';
import { type LanguageMap, publicLanguages } from './languages.ts';
import { log } from './logger.ts';
import { RunQueue } from './queue.ts';
import { HttpError } from './types.ts';

const send = (res: http.ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), 'Cache-Control': 'no-store', ...extra });
  res.end(payload);
};

function readBody(req: http.IncomingMessage, max: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > max) return reject(new HttpError(413, 'body_too_large'));
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) {
        reject(new HttpError(413, 'body_too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createServer(cfg: Config, languages: LanguageMap) {
  const queue = new RunQueue(cfg.concurrency, cfg.maxQueue);
  const replay = new ReplayCache((cfg.replayWindowSec * 2 + 5) * 1000);
  let dockerOk = { at: 0, ok: false };

  const server = http.createServer(async (req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    try {
      if (req.method === 'GET' && url === '/health') {
        if (Date.now() - dockerOk.at > 10_000) dockerOk = { at: Date.now(), ok: await dockerHealthy(cfg) };
        return send(res, dockerOk.ok ? 200 : 503, { ok: dockerOk.ok, docker: dockerOk.ok, queue: queue.stats });
      }
      if (req.method === 'GET' && url === '/languages') return send(res, 200, { languages: publicLanguages(languages) });
      if (url !== '/run') return send(res, 404, { error: 'not_found' });
      if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' }, { Allow: 'POST' });

      const body = await readBody(req, cfg.maxBodyBytes);
      const v = verifyRequest({
        secret: cfg.secret,
        timestamp: req.headers['x-turnin-ts'] as string | undefined,
        signature: req.headers['x-turnin-sig'] as string | undefined,
        body,
        windowSec: cfg.replayWindowSec,
        replay,
      });
      if (!v.ok) {
        log('warn', 'auth_rejected', { reason: v.reason });
        return send(res, 401, { error: 'unauthorized' });
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(body.toString('utf8'));
      } catch {
        throw new HttpError(400, 'invalid_json');
      }
      let result;
      try {
        result = await queue.run(() => execute(cfg, languages, parsed));
      } catch (e) {
        if (e instanceof Error && e.message === 'queue_full') {
          return send(res, 503, { error: 'busy' }, { 'Retry-After': '2' });
        }
        throw e;
      }
      log('info', 'run', {
        language: (parsed as { language?: string }).language,
        status: result.status,
        time_ms: result.time_ms,
        memory_kb: result.memory_kb,
        stdout_bytes: result.stdout.length,
      });
      return send(res, 200, result);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.code });
      log('error', 'unhandled', { detail: String((e as Error)?.message ?? e).slice(0, 200) });
      if (!res.headersSent) send(res, 500, { error: 'internal' });
    }
  });
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  return { server, queue };
}
