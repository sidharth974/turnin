import { loadConfig } from './config.ts';
import { reapStale } from './executor.ts';
import { loadLanguages } from './languages.ts';
import { log } from './logger.ts';
import { createServer } from './server.ts';

const cfg = loadConfig();
const languages = loadLanguages(cfg.languagesFile || undefined);
const reaped = await reapStale(cfg).catch(() => 0);
const { server } = createServer(cfg, languages);
server.listen(cfg.port, cfg.host, () =>
  log('info', 'listening', { port: cfg.port, concurrency: cfg.concurrency, languages: Object.keys(languages).length, reaped, runtime: cfg.dockerRuntime || 'default' }),
);

const shutdown = (sig: string) => {
  log('info', 'shutdown', { sig });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 20_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
