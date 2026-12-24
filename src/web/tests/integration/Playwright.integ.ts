import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';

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
    const info = test.info();
    const port = String(address.port);
    const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
    const run = promisify(execFile)(
      process.execPath,
      [
        cli,
        'test',
        'Invitation.e2e.ts',
        '--global-timeout=10000',
        '--output',
        info.outputPath('child'),
      ],
      {
        cwd: new URL('../../', import.meta.url),
        env: {
          NODE_ENV: 'development',
          PORT: port,
          FILE_STORAGE_DIRECTORY: info.outputPath('storage'),
        },
      },
    );
    await expect(run).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining(`http://localhost:${port} is already used`),
    });
    expect(requests).toEqual([]);
  });
});
