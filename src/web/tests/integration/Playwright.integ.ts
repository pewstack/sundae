import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';

async function runPlaywright(args: string[], env: NodeJS.ProcessEnv) {
  const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
  return await promisify(execFile)(
    process.execPath,
    [cli, 'test', ...args, '--output', test.info().outputPath('child')],
    { cwd: new URL('../../', import.meta.url), env },
  );
}

test.describe('PostgreSQL test job', () => {
  test('fails when PostgreSQL server tools are missing', async () => {
    const run = runPlaywright(
      ['-c', 'playwright.postgres.config.ts', 'SongsConcurrency.integ.ts', '--reporter=list'],
      { NODE_ENV: 'test', PATH: test.info().outputPath('empty-path') },
    );
    await expect(run).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining('PostgreSQL tests require initdb'),
    });
  });
});

test.describe('Playwright web server', () => {
  test('refuses an occupied local port before sending any HTTP requests', async () => {
    const requests: string[] = [];
    await using server = createServer((request, response) => {
      requests.push(`${request.method} ${request.url}`);
      response.end();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Expected a TCP port');
    }

    // Run the real config in local mode, even when the parent suite runs on CI.
    const port = String(address.port);
    const run = runPlaywright(['Invitation.e2e.ts', '--global-timeout=10000'], {
      NODE_ENV: 'development',
      PORT: port,
      FILE_STORAGE_DIRECTORY: test.info().outputPath('storage'),
    });
    await expect(run).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining(`http://localhost:${port} is already used`),
    });
    expect(requests).toEqual([]);
  });
});
