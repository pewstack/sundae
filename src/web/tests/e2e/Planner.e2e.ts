import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { OrderItem } from '@sundae/app-planner/contracts';
import {
  addChurch,
  joinOrganization,
  openChurches,
  openChurchMemberRole,
  openDetails,
  signUpAndCreateOrganization,
} from './ChurchSetup';

async function enablePlanner(page: Page, name: string) {
  await addChurch(page, name);
  await page.getByRole('link', { name, exact: true }).click();
  await page.getByLabel('Church time zone').selectOption('America/New_York');
  const save = page.getByRole('button', { name: 'Save time zone' });
  await save.click();
  await expect(save).toBeDisabled();
  await expect(page.getByLabel('Church time zone')).toBeEnabled();
  await page.getByRole('button', { name: 'Enable Planner' }).click();
  await expect(page.getByRole('button', { name: 'Disable Planner' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to churches' }).click();
  await expect(page.getByRole('button', { name: 'Add a church' })).toBeVisible();
}

function topEdge(element: Element) {
  return element.getBoundingClientRect().top;
}

function bottomEdge(element: Element) {
  return element.getBoundingClientRect().bottom;
}

function newPlan(page: Page) {
  return page.getByRole('form', { name: 'New plan' });
}

async function createPlan(page: Page) {
  await newPlan(page).getByRole('button', { name: 'Create plan' }).click();
  await expect(newPlan(page)).toBeHidden();
  await expect(page).toHaveURL(/[?&]plan=/u);
}

async function startPlanning(page: Page) {
  const { testId, project, retry } = test.info();
  // A retry shares the database with the previous attempt, including its guest account.
  const identity = `${project.name}-${testId}-${retry}`;
  faker.seed([...new TextEncoder().encode(identity)]);
  await signUpAndCreateOrganization(page, `planner-${identity}@example.com`);
  await openChurches(page);
  await enablePlanner(page, 'North');
  const root = page.url().replace(/\/churches$/u, '');
  await page.getByRole('link', { name: 'Go to the workspace' }).click();
  await page.getByRole('button', { name: 'New service type' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Sunday worship');
  await expect(dialog.getByLabel('Service time zone')).toHaveValue('America/New_York');
  await dialog.getByLabel('Venue').fill('Main hall');
  await dialog.getByRole('button', { name: 'Save service type' }).click();
  await page.getByRole('button', { name: 'New plan', exact: true }).click();
  await newPlan(page).getByLabel('Service date').fill('2030-03-03');
  await newPlan(page).getByText('More details and schedule').click();
  await newPlan(page).getByLabel('Theme').fill('Grace');
  await newPlan(page).getByLabel('Notes').fill('Rehearsal notes');
  return root;
}

async function savePlan(page: Page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page).toHaveURL(/[?&]plan=/u);
}

async function openPlannerRole(options: {
  settings: Page;
  reader: Page;
  baseURL: string | undefined;
}) {
  const { settings, reader, baseURL } = options;
  const root = await startPlanning(settings);
  await createPlan(settings);
  const link = settings.url();
  await joinOrganization({ page: reader, ownerPage: settings, role: 'member', baseURL });
  await settings.goto(`${root}/users`);
  await settings.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
  await settings.getByRole('switch', { name: 'North' }).click();
  await expect(settings.getByRole('switch', { name: 'North' })).toBeChecked();
  const ungranted = await reader.request.get(link);
  expect(ungranted.status()).toBe(404);
  await settings.goto(`${root}/churches`);
  const member = await openChurchMemberRole(settings, 'North');
  await member.getByRole('button', { name: /^Planner /u }).click();
  await member.getByRole('checkbox', { name: 'Read Service plans' }).check();
  const saveRole = async () => {
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
  };
  return { root, link, member, saveRole };
}

async function limitToAssignedPlans(page: Page) {
  await page.getByText('Plan access', { exact: true }).click();
  await page.getByLabel('Planner member').selectOption({ index: 1 });
  await page.getByRole('checkbox', { name: 'All service types' }).click();
  await page.getByRole('checkbox', { name: 'Sunday worship' }).click();
  await page.getByRole('checkbox', { name: 'Assigned plans only' }).click();
  await page.getByRole('button', { name: 'Save access' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
}

async function editPlan(page: Page) {
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: 'Edit plan' }).click();
}

async function changePlanStatus(page: Page, name: 'Cancel service' | 'Archive plan') {
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name }).click();
  await page.getByRole('dialog', { name }).getByRole('button', { name }).click();
}

function orderEditor(page: Page) {
  return page.locator('#order-editor');
}

async function saveChanges(page: Page) {
  const editor = orderEditor(page);
  await editor.getByRole('button', { name: 'Save changes' }).press('Enter');
  await expect(editor).toBeHidden();
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible();
}

async function seedFullOrder(page: Page) {
  const items = Array.from({ length: 200 }, (_, index): OrderItem => ({
    id: crypto.randomUUID(),
    kind: 'general',
    section: 'during',
    title: `Reading ${index + 1}`,
    key: '',
    duration: 60,
    serviceIds: null,
    leader: '',
    cue: '',
    notes: '雪'.repeat(1675),
    music: '',
    technical: '',
  }));

  // Populate all 200 rows just below one MiB. Only intercept this setup save.
  await page.getByRole('button', { name: 'Edit target length' }).click();
  await orderEditor(page)
    .getByLabel(/Target length/u)
    .fill('60');
  await page.route(
    page.url(),
    async (route) => {
      const body = route.request().postData() ?? '';
      const postData = body.replace('"items":[]', `"items":${JSON.stringify(items)}`);
      expect(Buffer.byteLength(postData)).toBeLessThan(1024 * 1024);
      await route.continue({ postData });
    },
    { times: 1 },
  );
  await saveChanges(page);
  return items;
}

async function saveLargeOrder(page: Page) {
  const [action] = await Promise.all([
    page.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        Boolean(request.headers()['next-action']) &&
        Boolean(request.postData()?.includes('"type":"order"')),
    ),
    saveChanges(page),
  ]);
  expect(action.postDataBuffer()?.byteLength).toBeGreaterThan(1024 * 1024);
  // React sends the action arguments in the root field of a multipart body.
  const body = new Response(action.postData(), { headers: action.headers() });
  const fields = await body.formData();
  const root = fields.get('0');
  if (typeof root !== 'string') {
    throw new TypeError('Missing Server Action arguments');
  }
  const args: unknown = JSON.parse(root);
  return args;
}

async function selectService(page: Page, time: string) {
  await page
    .getByRole('combobox', { name: 'Service time', exact: true })
    .selectOption({ label: time });
}

async function addPosition(page: Page, options: { name: string; group?: string; time?: string }) {
  const add = page.getByRole('button', { name: 'Add position', exact: true });
  await expect(add).toBeEnabled();
  await add.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add position' });
  await dialog.getByLabel('Position', { exact: true }).fill(options.name);
  if (options.group) {
    await dialog.getByLabel('Team', { exact: true }).fill(options.group);
  }
  if (options.time) {
    await dialog.getByLabel('Service time', { exact: true }).selectOption({ label: options.time });
  }
  await dialog.getByRole('button', { name: 'Add position' }).press('Enter');
  await expect(dialog).toBeHidden();
  await expect(add).toBeEnabled();
}

async function addItem(
  page: Page,
  options: {
    title: string;
    duration: string;
    key?: string;
    leader?: string;
    placement?: 'response' | 'closing';
    laterOnly?: boolean;
  },
) {
  await page.getByRole('button', { name: 'Add item' }).press('Enter');
  const item = orderEditor(page);
  if (options.key) {
    await item.getByLabel('Item type').selectOption('song');
    await item.getByLabel('Key', { exact: true }).fill(options.key);
  }
  await item.getByLabel('Title', { exact: true }).fill(options.title);
  await item.getByLabel(/Duration/u).fill(options.duration);
  if (options.leader) {
    await item.getByLabel('Person or role').fill(options.leader);
  }
  if (options.laterOnly) {
    await item.getByRole('checkbox', { name: '09:00' }).press('Space');
  }
  if (options.placement) {
    await item.getByText('More options').press('Enter');
    await item.getByLabel('Placement in week comparison').selectOption(options.placement);
  }
  await saveChanges(page);
}

async function publishSong(page: Page, root: string, chart = '[G]Rehearsed words') {
  const settings = await page.context().newPage();
  await settings.goto(`${root}/churches`);
  await settings.getByRole('link', { name: 'North', exact: true }).click();
  await settings.getByRole('button', { name: 'Enable Songs' }).click();
  await expect(settings.getByRole('button', { name: 'Disable Songs' })).toBeVisible();

  await page.goto(`${root}/north/songs`);
  await page.getByRole('button', { name: 'New song' }).click();
  const create = page.getByRole('form', { name: 'New song' });
  await create.getByLabel('Title', { exact: true }).fill('Daybreak');
  await create.getByRole('button', { name: 'ChordPro source editor' }).click();
  await create.getByLabel('Lyrics and chords').fill(chart);
  await create.getByRole('button', { name: 'Save song' }).click();
  await expect(page.getByRole('heading', { name: 'Daybreak', exact: true })).toBeVisible();

  return settings;
}

async function readTranslations(page: Page, link: string) {
  const translations = [
    { locale: 'fr', print: 'Imprimer tout le déroulement' },
    { locale: 'sv', print: 'Skriv ut hela ordningen' },
    { locale: 'ru', print: 'Распечатать весь порядок' },
    { locale: 'en', print: 'Print full order' },
  ];
  // Navigate the same reader tab through each localized link in turn.
  /* oxlint-disable no-await-in-loop */
  for (const { locale, print } of translations) {
    const url = new URL(link);
    url.pathname = `/${locale}${url.pathname}`;
    await page.goto(url.href);
    const article = page.getByRole('article');
    await expect(article.getByRole('button', { name: print })).toBeVisible();
    await expect(article.getByText('D', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  }
  /* oxlint-enable no-await-in-loop */
}

// Each scenario owns its users and church, so the browser shards can split this file.
test.describe.configure({ mode: 'parallel' });

test.describe('Planner', () => {
  test('staffs a month in Compare weeks by keyboard and desktop drag without sending', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await createPlan(page);
    await page.goto(`${root}/north/planner/teams`);
    const dialog = page.getByRole('dialog');
    const save = dialog.getByRole('button', { name: 'Save changes' });
    await page.getByRole('button', { name: 'New team' }).click();
    await dialog.getByLabel('Team name').fill('Hospitality');
    await dialog.getByRole('checkbox', { name: 'Sunday worship' }).check();
    await save.click();
    await page.getByRole('button', { name: 'Add position' }).click();
    await dialog.getByLabel('Position', { exact: true }).fill('Host');
    await save.click();
    await expect(page.getByRole('button', { name: 'Edit Host' })).toBeVisible();
    await page.getByRole('button', { name: 'Add member' }).click();
    await dialog.getByRole('combobox').selectOption({ label: 'Owner' });
    await dialog.getByRole('checkbox', { name: 'Host' }).check();
    await save.click();
    await expect(page.getByRole('button', { name: 'Edit Owner' })).toBeVisible();

    await page.goto(`${root}/north/planner/overview`);
    await page.getByRole('button', { name: 'Plan multiple services' }).click();
    await newPlan(page).getByLabel('First service date').fill('2030-04-07');
    await newPlan(page).getByLabel('Dates to review').fill('4');
    await newPlan(page).getByRole('button', { name: 'Review dates' }).click();
    await newPlan(page).getByRole('button', { name: 'Create plans' }).click();
    const matrix = page.getByRole('table');
    const assign = matrix.getByRole('button', { name: /^Assign volunteer ·/u });
    const move = matrix.getByRole('button', { name: /^Move volunteer ·/u });
    await expect(assign).toHaveCount(4);
    await page.setViewportSize({ width: 320, height: 740 });
    await expect(assign).toHaveCount(1);
    await matrix.getByRole('button', { name: 'Music', exact: true }).press('Enter');
    const views = page.getByRole('button', { name: 'Saved views' });
    await views.press('Enter');
    await dialog.getByLabel('View name').fill('April hosts');
    await dialog.getByRole('button', { name: 'Save current view' }).press('Enter');
    await expect(dialog.getByRole('button', { name: 'April hosts', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goto(`${root}/north/planner/overview`);
    await views.press('Enter');
    await dialog.getByRole('button', { name: 'April hosts', exact: true }).press('Enter');
    await expect(assign).toHaveCount(1);
    await expect(matrix.getByRole('button', { name: 'Music', exact: true })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(page.url()).not.toContain('hosts');
    await assign.press('Enter');
    await dialog.getByLabel('Find a volunteer').selectOption({ index: 1 });
    await dialog.getByRole('button', { name: 'Assign volunteer', exact: true }).press('Enter');
    await expect(move).toBeFocused();
    await page.keyboard.press('Enter');
    await matrix.getByRole('button', { name: 'Next plan', exact: true }).press('Enter');
    await matrix.getByRole('button', { name: /^Move here ·/u }).press('Enter');
    await expect(dialog).toContainText('2030-04-07');
    await expect(dialog).toContainText('2030-04-14');
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await dialog.getByRole('button', { name: 'Move volunteer' }).press('Enter');
    await expect(move).toHaveAccessibleName(/2030-04-14/u);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(assign).toHaveCount(3);
    await move.dragTo(matrix.getByRole('button', { name: /Assign volunteer · 2030-04-21/u }));
    await expect(dialog).toContainText('2030-04-14');
    await expect(dialog).toContainText('2030-04-21');
    await dialog.getByRole('button', { name: 'Move volunteer' }).click();
    await expect(move).toHaveAccessibleName(/2030-04-21/u);
    const checks = matrix.getByRole('checkbox');
    await checks.nth(0).check();
    await checks.nth(2).check();
    await page.getByRole('button', { name: 'Team lineups' }).click();
    await dialog.getByLabel('Lineup name').fill('Early team');
    await dialog.getByLabel('Host · 1').selectOption({ label: 'Owner' });
    await dialog.getByRole('button', { name: 'Save lineup' }).click();
    await dialog.getByRole('button', { name: 'Early team · Hospitality', exact: true }).click();
    await expect(dialog).toContainText('Already assigned');
    await expect(dialog).not.toContainText('2030-04-14');
    await dialog.getByRole('button', { name: 'Assign volunteers' }).click();
    await expect(move).toHaveCount(2);
    await page.getByRole('button', { name: 'Review requests' }).click();
    await dialog.getByRole('button', { name: 'Review recipients' }).click();
    await expect(dialog).toContainText('Recipients · 1');
    await expect(dialog).toContainText('2030-04-07');
    await expect(dialog).not.toContainText('2030-04-14');
    await page.keyboard.press('Escape');
    await checks.nth(1).check();
    await checks.nth(3).check();
    await page.getByRole('button', { name: 'Auto-schedule' }).click();
    await dialog.getByRole('button', { name: 'Suggest volunteers' }).click();
    await expect(dialog).toContainText('Proposed assignments · 2');
    await dialog.getByRole('button', { name: 'Assign volunteers' }).click();
    await expect(move).toHaveCount(4);
    await page.reload();
    await expect(move).toHaveCount(4);
    await expect(matrix).not.toContainText('Pending');
  });

  test('configures note categories and limits a volunteer to assigned plans', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const reader = await browser.newPage({ viewport: { width: 360, height: 740 } });
    const { root, link, saveRole } = await openPlannerRole({ settings: page, reader, baseURL });
    await saveRole();
    const settings = `${root}/north/planner/service-types`;
    await page.goto(settings);
    await page.getByText('Note categories', { exact: true }).click();
    await page.getByLabel('Category name').fill('Hospitality');
    await page.getByRole('button', { name: 'Save category' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await page.goto(link);
    const dialog = page.getByRole('dialog');
    const add = async (text: string, audience: string) => {
      await page.getByRole('button', { name: 'Add note', exact: true }).click();
      await dialog.getByLabel('Visible to').selectOption(audience);
      await dialog.getByLabel('Note text').fill(text);
      await dialog.getByRole('button', { name: 'Save note' }).click();
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    };
    await add('Confirm welcome desk staffing', 'private');
    await add('Meet in the foyer', 'everyone');
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByText('Confirm welcome desk staffing')).toBeHidden();
    await expect(page.getByText('Meet in the foyer')).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    await reader.goto(link);
    await expect(reader.getByText('Confirm welcome desk staffing')).toHaveCount(0);
    await expect(reader.getByText('Meet in the foyer')).toBeVisible();
    const readerPage = await reader.request.get(link);
    expect(await readerPage.text()).not.toContain('Confirm welcome desk staffing');
    await page.goto(settings);
    await page.setViewportSize({ width: 360, height: 740 });
    await limitToAssignedPlans(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    const revokedPage = await reader.request.get(link);
    expect(revokedPage.status()).toBe(404);
    await reader.close();
  });

  test('streams a private backing track to a phone while the reader has access', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const reader = await browser.newPage({ viewport: { width: 360, height: 740 } });
    const settings = await page.context().newPage();
    const { link, member, saveRole } = await openPlannerRole({ settings, reader, baseURL });
    await saveRole();
    await page.goto(link);
    await addItem(page, { title: 'Rehearsal', duration: '5' });
    const information = page.getByRole('complementary', { name: 'Plan information' });
    await information.getByRole('button', { name: 'Attach to plan' }).click();
    const dialog = page.getByRole('dialog');
    const filename = 'Répétition.wav';
    // Silent mono PCM, larger than both the action and proxy body limits.
    const buffer = Buffer.alloc(14_400_044);
    buffer.write('RIFF');
    buffer.writeUInt32LE(buffer.length - 8, 4);
    buffer.write('WAVEfmt ', 8);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(8000, 24);
    buffer.writeUInt32LE(16_000, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(buffer.length - 44, 40);
    await dialog
      .getByLabel('Choose file')
      .setInputFiles({ name: filename, mimeType: 'audio/wav', buffer });
    await dialog.getByRole('button', { name: 'Upload file' }).click();
    const attach = dialog.getByRole('button', { name: 'Attach file' });
    await expect(attach).toBeEnabled();
    await dialog.getByRole('searchbox').fill('Répét');
    await dialog.getByRole('button', { name: 'Search files' }).click();
    await attach.click();
    await expect(dialog).toBeHidden();
    const download = information.getByRole('link', { name: 'Download' });
    await expect(download).toBeVisible();
    const href = await download.getAttribute('href');
    const path = href?.split('?')[0];
    if (!path) {
      throw new Error('Missing media link');
    }
    const range = async () => await reader.request.get(path, { headers: { Range: 'bytes=8-15' } });
    const firstRange = await range();
    expect(firstRange.status()).toBe(206);
    const options = page.getByRole('button', { name: 'Options for Rehearsal' });
    await options.press('Enter');
    await page.getByRole('menuitem', { name: 'Attach to item' }).press('Enter');
    await attach.click();
    await expect(options).toBeFocused();
    await expect(page.getByRole('button', { name: 'Attachments · Rehearsal · 1' })).toBeVisible();
    await reader.goto(link);
    await expect(reader.getByRole('button', { name: 'Media library' })).toHaveCount(0);
    const files = reader.getByRole('button', { name: 'Attachments · Rehearsal · 1' });
    await files.press('Enter');
    const itemFiles = reader.getByRole('dialog');
    await expect(itemFiles.getByRole('link', { name: 'Download' })).toHaveAttribute(
      'download',
      filename,
    );
    await expect(itemFiles.getByRole('button', { name: 'Detach' })).toHaveCount(0);
    await reader.keyboard.press('Escape');
    await expect(files).toBeFocused();
    await reader.getByRole('button', { name: 'Plan information' }).click();
    await reader.getByRole('button', { name: 'Preview file' }).click();
    await expect
      .poll(
        async () =>
          await reader.locator('audio').evaluate((node: HTMLAudioElement) => node.duration),
      )
      .toBeCloseTo(900);
    const part = await range();
    expect(part.status()).toBe(206);
    expect(part.headers()['content-range']).toBe(`bytes 8-15/${buffer.length}`);
    expect(part.headers()['content-disposition']).toContain('inline');
    expect(part.headers()['cache-control']).toContain('no-store');
    const segment = await part.body();
    expect(segment.toString()).toBe('WAVEfmt ');
    const full = await reader.request.get(`${path}?download=1`);
    expect(full.headers()['content-disposition']).toContain(
      "attachment; filename*=UTF-8''R%C3%A9p%C3%A9tition.wav",
    );
    const downloaded = await full.body();
    expect(downloaded.equals(buffer)).toBeTruthy();
    await member.getByRole('checkbox', { name: 'Read Service plans' }).uncheck();
    await saveRole();
    const revoked = await range();
    expect(revoked.status()).toBe(404);
    await reader.close();
  });

  test('keeps the director cue and both items in view while backstage notes scroll', async ({
    page,
  }) => {
    await startPlanning(page);
    await createPlan(page);
    const title = 'Welcome, announcements and community news';
    const next = 'Call to worship and prayer';
    await page.getByRole('button', { name: 'Add item' }).press('Enter');
    const item = orderEditor(page);
    await item.getByLabel('Title', { exact: true }).fill(title);
    await item.getByLabel(/Duration/u).fill('5');
    await item.getByLabel('Entrance cue').fill('Bring up the house lights. '.repeat(5));
    await item.getByText('More options').press('Enter');
    await item.getByLabel('Technical notes').fill('Switch to camera two. '.repeat(60));
    await saveChanges(page);
    await addItem(page, { title: next, duration: '3' });
    await page.getByRole('tab', { name: 'Live', exact: true }).click();
    const live = page.getByRole('tabpanel', { name: 'Live' });
    await live.getByRole('button', { name: 'Start service' }).click();
    await live.getByRole('textbox', { name: 'Send backstage cue' }).fill('Open mic two');
    await live.getByRole('button', { name: 'Send backstage cue' }).click();
    const popup = page.waitForEvent('popup');
    await live.getByRole('link', { name: 'Backstage monitor' }).click();
    const monitor = await popup;
    const cue = monitor.getByRole('status').filter({ hasText: 'Open mic two' });
    const notes = monitor.getByRole('region', { name: 'Notes' });
    await expect(notes).toContainText(/Bring up the house lights.*Switch to camera two/u);
    // Resize the same display while the service is running.
    /* oxlint-disable no-await-in-loop */
    for (const viewport of [
      { width: 1024, height: 768 },
      { width: 320, height: 640 },
      { width: 640, height: 320 },
    ]) {
      await monitor.setViewportSize(viewport);
      await expect(cue).toBeInViewport({ ratio: 1 });
      await expect(monitor.getByRole('timer')).toBeInViewport({ ratio: 1 });
      await expect(monitor.getByRole('heading', { name: title })).toBeInViewport({ ratio: 1 });
      await expect(monitor.getByRole('heading', { name: next })).toBeInViewport({ ratio: 1 });
    }
    /* oxlint-enable no-await-in-loop */
    await notes.press('End');
    await expect
      .poll(async () => await notes.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    await expect(cue).toBeInViewport({ ratio: 1 });
    await monitor.close();
  });

  test('runs Live across a phone, a director and a dedicated confidence monitor', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const reader = await browser.newPage({ viewport: { width: 320, height: 720 } });
    const settings = await page.context().newPage();
    const { link, member, saveRole } = await openPlannerRole({ settings, reader, baseURL });
    await saveRole();
    await page.goto(link);
    const liveTab = page.getByRole('tab', { name: 'Live', exact: true });
    await liveTab.click();
    const live = page.getByRole('tabpanel', { name: 'Live' });
    await expect(live.getByText('There are no items to run at this time.')).toBeVisible();
    await expect(live.getByRole('button', { name: 'Start service' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Order', exact: true }).click();
    await editPlan(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Service time', { exact: true }).fill('09:00');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:30');
    await savePlan(page);
    await addItem(page, { title: 'Welcome', duration: '0:01' });
    await addItem(page, { title: 'Late welcome', duration: '2', laterOnly: true });
    await addItem(page, { title: 'Reading', duration: '1' });
    await liveTab.click();
    await live.getByRole('button', { name: 'Start service' }).click();
    await live.getByRole('button', { name: 'Pause' }).click();
    await expect(live.getByText('Paused', { exact: true })).toBeVisible();
    await expect(live.getByText(/Service started/u)).toBeVisible();
    await expect(page).toHaveURL(/panel=live/u);
    const editor = await page.context().newPage();
    await editor.goto(link);
    await editor.getByRole('button', { name: 'Edit item Welcome', exact: true }).click();
    await orderEditor(editor).getByLabel('Title', { exact: true }).fill('Updated welcome');
    await saveChanges(editor);
    await editor.close();
    await expect(live.getByText(/This run keeps the order it started with/u)).toBeVisible();
    await reader.goto(page.url());
    const phone = reader.getByRole('tabpanel', { name: 'Live' });
    await expect(phone.getByText('Paused', { exact: true })).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Take control' })).toHaveCount(0);
    await expect(phone.getByRole('link', { name: 'Backstage monitor' })).toHaveCount(0);
    const service = phone.getByLabel('Service time', { exact: true });
    await service.selectOption({ index: 1 });
    await expect(phone.getByText('Waiting for the director')).toBeVisible();
    await expect(phone.locator('h2')).toHaveText('Updated welcome');
    await expect(phone.locator('h3')).toHaveText('Late welcome');
    await service.selectOption({ index: 0 });
    await expect(phone.getByText('Paused', { exact: true })).toBeVisible();
    await expect(phone.locator('h2')).toHaveText('Welcome');
    await expect(phone.locator('h3')).toHaveText('Reading');
    await member.getByRole('checkbox', { name: 'Read Live production' }).check();
    await saveRole();
    await reader.reload();
    await expect(phone.getByRole('textbox', { name: 'Reply backstage' })).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Take control' })).toHaveCount(0);
    const popup = page.waitForEvent('popup');
    await live.getByRole('link', { name: 'Confidence monitor' }).click();
    const monitor = await popup;
    await expect(monitor.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    if (await monitor.evaluate(() => document.fullscreenEnabled)) {
      await monitor.getByRole('button', { name: 'Full screen', exact: true }).click();
      await monitor.getByRole('button', { name: 'Exit full screen' }).click();
    }
    await live.getByRole('textbox', { name: 'Send backstage cue' }).fill('Open mic two');
    await live.getByRole('button', { name: 'Send backstage cue' }).click();
    await expect(phone.getByRole('status')).toContainText('Open mic two');
    await phone.getByRole('textbox', { name: 'Reply backstage' }).fill('Audio ready');
    await phone.getByRole('button', { name: 'Reply backstage' }).click();
    await expect(live.getByText('Audio ready')).toBeVisible();
    await live.getByRole('button', { name: 'Resume' }).click();
    await expect(monitor.getByText('Overtime')).toBeVisible();
    await expect(monitor.locator('body')).not.toContainText(
      /Open mic two|Audio ready|Rehearsal notes/u,
    );
    await reader.context().setOffline(true);
    await expect(phone.getByText(/Planner will reconnect/u)).toBeVisible();
    await live.getByRole('button', { name: 'Next item' }).click();
    await expect(monitor.locator('h2')).toHaveText('Reading');
    await reader.context().setOffline(false);
    await expect(phone.locator('h2')).toHaveText('Reading');
    expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.reload();
    const takeover = live.getByRole('button', { name: 'Take control' });
    await takeover.click();
    await takeover.click();
    const end = live.getByRole('button', { name: 'End service' });
    await end.click();
    await end.click();
    await expect(phone.getByRole('heading', { name: 'Timing review' })).toBeVisible();
    await expect(phone.getByRole('row', { name: /Reading/u })).toContainText('1:00');
    await expect(monitor.getByRole('heading', { name: 'Service ended' })).toBeVisible();
    await monitor.close();
    await member.getByRole('checkbox', { name: 'Read Live production' }).uncheck();
    await saveRole();
    await expect(phone.getByRole('heading', { name: 'Timing review' })).toHaveCount(0);
    await reader.close();
    await settings.close();
  });

  for (const { source, role } of [
    { source: 'Account menu', role: 'button' },
    { source: 'Search workspace', role: 'option' },
  ] as const) {
    test(`guards sign-out from ${source} with unsaved order edits`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: 1440, height: 900 });
      await startPlanning(page);
      await createPlan(page);
      await page.getByRole('button', { name: 'Add item', exact: true }).click();
      const title = orderEditor(page).getByLabel('Title', { exact: true });
      await title.fill('Unsaved welcome');

      let signOuts = 0;
      page.on('request', (request) => {
        if (new URL(request.url()).pathname === '/api/auth/sign-out') {
          signOuts += 1;
        }
      });
      const open = page.getByRole('button', { name: source });
      const signOut = page.getByRole(role, { name: 'Sign out' });
      const guard = page.getByRole('alertdialog');
      const keep = guard.getByRole('button', { name: 'Keep editing' });
      await open.click();
      await signOut.click();
      await expect(keep).toBeFocused();
      await keep.click();
      await expect(title).toHaveValue('Unsaved welcome');
      const session = await page.request.get('/api/auth/get-session');
      expect(await session.json()).toMatchObject({ user: { name: 'Owner' } });
      expect(signOuts).toBe(0);

      await open.click();
      await signOut.click();
      await expect(guard).toBeVisible();
      expect(signOuts).toBe(0);
      await guard.getByRole('button', { name: 'Discard changes' }).click();
      await expect(page).toHaveURL('/sign-in');
      expect(signOuts).toBe(1);
    });
  }

  test('opens the next service, staffing and week comparison from Services', async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 900 });
    await startPlanning(page);
    const dialog = newPlan(page);
    await dialog.getByLabel('Plan title').fill('Living water');
    await dialog.getByLabel('Sermon series').fill('Rivers');
    await createPlan(page);
    await page.getByRole('tab', { name: 'Teams' }).press('Enter');
    await addPosition(page, { name: 'Sound' });
    const back = page.getByRole('button', { name: 'Back to services' });
    await back.press('Enter');
    const agenda = page.getByRole('tab', { name: 'Agenda' });
    await expect(agenda).toHaveAttribute('aria-selected', 'true');
    const next = page.getByRole('row', { name: /Next.*Living water/u });
    await next.getByRole('button', { name: 'Plan details' }).press('Enter');
    await expect(page.getByText('10:00 · Main hall')).toBeVisible();
    await page.getByRole('button', { name: /Sound.*Find a volunteer/u }).press('Enter');
    await expect(page).toHaveURL(/panel=teams.*position=/u);
    await expect(page.getByLabel('Find a volunteer')).toBeVisible();
    await back.press('Enter');

    const compare = page.getByRole('tab', { name: 'Compare weeks' });
    await compare.press('Enter');
    await expect(compare).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('link', { name: 'Services', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByRole('button', { name: 'New plan', exact: true }).click();
    await dialog.getByLabel('Service date').fill('2030-04-07');
    await dialog.getByLabel('Plan title').fill('At the well');
    await newPlan(page).getByText('More details and schedule').click();
    await dialog.getByLabel('Sermon series').fill('Rivers');
    await createPlan(page);
    await page.getByRole('button', { name: 'Back to week comparison' }).press('Enter');
    await expect(compare).toHaveAttribute('aria-selected', 'true');
    await agenda.press('Enter');
    await expect(page.getByRole('button', { name: /At the well/u })).toBeVisible();
    const grouping = page.getByRole('combobox', { name: 'Group by' });
    await expect(grouping).toHaveValue('');
    const agendaTable = page.getByRole('table', { name: 'Agenda' });
    await expect(agendaTable.getByRole('row')).toHaveCount(3);
    await expect(agendaTable.getByRole('row').nth(1)).toContainText('Living water');
    await grouping.selectOption('serviceType');
    await expect(page).toHaveURL(/groupBy=serviceType/u);
    await expect(
      agendaTable.getByRole('button', { name: /Sunday worship.*2 plans/u }),
    ).toBeVisible();
    await grouping.selectOption('');
    await expect(page).not.toHaveURL(/groupBy=/u);
    await page.getByRole('button', { name: 'Date', exact: true }).press('Enter');
    await expect(page).toHaveURL(/sort=desc/u);
    await expect(page.getByRole('row').nth(1)).toContainText('At the well');
    await page.setViewportSize({ width: 320, height: 740 });
    const content = page.locator('[data-slot="workspace-content"]');
    expect(
      await content.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await page.getByRole('button', { name: 'Open plan' }).press('Enter');
    await expect(
      page.getByRole('article').getByRole('heading', { name: 'Living water' }),
    ).toBeVisible();
    await back.press('Enter');
    await expect(page.getByRole('button', { name: 'Open plan' })).toBeFocused();
    await expect(grouping).toHaveValue('');
    await expect(page.getByRole('columnheader', { name: 'Date' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  test('guards plan notes and multi-week edits on Back and reload', async ({ page }) => {
    test.slow();
    await startPlanning(page);
    const list = page.url();
    const dialog = page.getByRole('dialog');
    const guard = page.getByRole('alertdialog');

    async function keepEdits() {
      const current = page.url();
      const prompt = page.waitForEvent('dialog');
      const reload = page.evaluate(() => {
        window.location.reload();
      });
      const warning = await prompt;
      await warning.dismiss();
      expect(warning.type()).toBe('beforeunload');
      await reload;
      await page.evaluate(() => {
        window.history.back();
      });
      await guard.getByRole('button', { name: 'Keep editing' }).press('Enter');
      await expect(guard).toBeHidden();
      await expect(page).toHaveURL(current);
    }

    async function discardEdits() {
      const current = page.url();
      await Promise.all([
        page.goBack(),
        guard.getByRole('button', { name: 'Discard changes' }).press('Enter'),
      ]);
      await expect(page).toHaveURL(list);
      await expect(page.getByRole('button', { name: 'New plan', exact: true })).toBeVisible();
      await page.goForward();
      await expect(page).toHaveURL(current);
      await expect(dialog).toBeHidden();
    }

    await createPlan(page);
    await editPlan(page);
    const notes = dialog.getByLabel('Notes');
    await notes.fill('Updated notes');
    await keepEdits();
    await expect(notes).toHaveValue('Updated notes');
    await discardEdits();
    await editPlan(page);
    await expect(notes).toHaveValue('Rehearsal notes');
    await notes.fill('Saved notes');
    await savePlan(page);
    await page.goBack();
    await expect(page).toHaveURL(list);

    await page.getByRole('tab', { name: 'Compare weeks', exact: true }).click();
    await expect(page).toHaveURL(/\/overview$/u);
    const overview = page.url();
    const theme = newPlan(page).getByLabel('Theme').first();
    const scripture = newPlan(page).getByLabel('Scripture').last();
    async function reviewDates() {
      await page.getByRole('button', { name: 'Plan multiple services' }).click();
      await newPlan(page).getByLabel('First service date').fill('2030-03-10');
      await newPlan(page).getByRole('button', { name: 'Review dates' }).click();
      await expect(theme).toHaveValue('');
      await expect(scripture).toHaveValue('');
      await theme.fill('Exodus');
      await scripture.fill('Exodus 12');
    }

    await reviewDates();
    await keepEdits();
    await expect(theme).toHaveValue('Exodus');
    await expect(scripture).toHaveValue('Exodus 12');
    await discardEdits();
    await reviewDates();
    await newPlan(page).getByRole('button', { name: 'Create plans' }).click();
    await expect(newPlan(page)).toBeHidden();
    await expect(page).toHaveURL(/from=2030-03-10/u);
    await page.goBack();
    await expect(page).toHaveURL(overview);
  });

  test('guards Back and Forward without the Navigation API', async ({ page }) => {
    test.slow();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'navigation', { value: undefined });
    });
    await startPlanning(page);
    const list = page.url();
    await createPlan(page);
    const detail = page.url();
    await editPlan(page);
    const notes = page.getByRole('dialog').getByLabel('Notes');
    const guard = page.getByRole('alertdialog');
    const keep = guard.getByRole('button', { name: 'Keep editing' });
    const discard = guard.getByRole('button', { name: 'Discard changes' });
    const traverse = async (delta: number) => {
      await page.evaluate((offset) => {
        window.history.go(offset);
      }, delta);
    };
    await notes.fill('Unsaved correction');
    await traverse(-1);
    await keep.click();
    await expect(page).toHaveURL(detail);
    await expect(notes).toHaveValue('Unsaved correction');
    await traverse(-1);
    await discard.click();
    await expect(page).toHaveURL(list);
    await page.getByRole('button', { name: 'New plan', exact: true }).click();
    await newPlan(page).getByText('More details and schedule').click();
    await newPlan(page).getByLabel('Notes').fill('Unsaved new plan');
    await traverse(1);
    await keep.click();
    await expect(page).toHaveURL(list);
    await expect(newPlan(page).getByLabel('Notes')).toHaveValue('Unsaved new plan');
    await traverse(1);
    await discard.click();
    await expect(page).toHaveURL(detail);
    await expect(page.getByRole('button', { name: 'More actions' })).toBeVisible();
    await expect(notes).toBeHidden();
  });

  test('restores filters and guards history and settings navigation', async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 900 });
    const root = await startPlanning(page);
    await page.getByLabel('Plan title').fill('Living water');
    await createPlan(page);
    await page.getByRole('button', { name: 'Back to services' }).press('Enter');
    await page.getByRole('button', { name: 'New plan', exact: true }).press('Enter');
    await page.getByLabel('Plan title').fill('The sower');
    await page.getByLabel('Service date').fill('2029-10-07');
    await createPlan(page);
    // Twenty earlier matches put Living water on page two, outside the initial list.
    await page.getByRole('link', { name: 'Services', exact: true }).press('Enter');
    await page.getByRole('tab', { name: 'Compare weeks' }).press('Enter');
    await expect(page).toHaveURL(`${root}/north/planner/overview`);
    await page.getByRole('button', { name: 'Plan multiple services' }).press('Enter');
    const series = newPlan(page);
    await series.getByLabel('First service date').fill('2029-10-14');
    await series.getByLabel('Dates to review').fill('20');
    await newPlan(page).getByText('More details and schedule').click();
    await series.getByLabel('Sermon series').fill('Living streams');
    await series.getByRole('button', { name: 'Review dates' }).press('Enter');
    await series.getByRole('button', { name: 'Create plans' }).press('Enter');
    await expect(series).toBeHidden();
    await page.goto(`${root}/north/planner?month=2030-03`);
    // The tab list enters the keyboard order once its controls have hydrated.
    await expect(page.getByRole('tablist', { name: 'Services' })).toHaveAttribute('tabindex', '0');
    const search = page.getByRole('searchbox', { name: 'Title or series' });
    const type = page.getByLabel('Service type', { exact: true });
    const row = page.getByRole('button', { name: /Mar 3, 2030.*10:00.*Living water/u });
    const other = page.getByRole('button', { name: /10:00.*The sower/u });
    await expect(other).toBeVisible();
    await type.selectOption({ label: 'Sunday worship' });
    await expect(page).toHaveURL(/type=/u);
    await search.fill('Living');
    await search.press('Enter');
    await expect(other).toHaveCount(0);
    expect(page.url()).not.toMatch(/Living|[?&]q=/u);
    await expect(page.getByText('Page 1', { exact: true })).toBeVisible();
    await expect(row).toHaveCount(0);

    const last = page.getByRole('button', { name: /Living streams.*Feb 24, 2030/u });
    const content = page.locator('[data-slot="workspace-content"]');
    const back = page.getByRole('button', { name: 'Back to services' });
    await expect(last).toBeVisible();
    await expect(last).not.toBeInViewport();
    await last.focus();
    await expect(last).toBeInViewport({ ratio: 1 });
    const top = await content.evaluate((element) => element.scrollTop);
    expect(top).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await expect(back).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => await content.evaluate((element) => element.scrollTop)).toBe(top);

    const day = page.getByRole('button', { name: /Sunday, March 3, 2030, scheduled events/u });
    await day.press('Enter');
    await expect(row).toBeFocused();
    await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^10:00 Sunday worship/u }).press('Enter');
    await expect(page).toHaveURL(/service=/u);
    await page.reload();
    await expect(page.getByRole('tablist', { name: 'Plan sections' })).toHaveAttribute(
      'tabindex',
      '0',
    );
    await back.press('Enter');
    await expect(row).toBeFocused();
    await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
    await expect(day).toHaveAttribute('aria-pressed', 'true');
    await expect(type.locator('option:checked')).toHaveText('Sunday worship');
    await expect(search).toHaveValue('Living');
    await expect(other).toHaveCount(0);
    const list = page.url();
    await row.press('Enter');
    await expect(back).toBeFocused();
    const detail = page.url();
    expect(list + detail).not.toMatch(/Living|[?&]q=/u);
    const add = page.getByRole('button', { name: 'Add item', exact: true });
    await add.press('Enter');
    const title = orderEditor(page).getByLabel('Title', { exact: true });
    await title.fill('Unsaved welcome');
    const guard = page.getByRole('alertdialog');
    const keep = guard.getByRole('button', { name: 'Keep editing' });
    const discard = guard.getByRole('button', { name: 'Discard changes' });
    // A cancelled Back never commits, so Playwright waits until a traversal is allowed.
    const firstBack = page.goBack();
    await expect(keep).toBeFocused();
    await keep.press('Enter');
    await expect(guard).toBeHidden();
    await expect(page).toHaveURL(detail);
    await expect(title).toHaveValue('Unsaved welcome');
    await Promise.all([firstBack, page.goBack(), discard.press('Enter')]);
    await expect(page).toHaveURL(list);
    await expect(search).toHaveValue('Living');
    await expect(row).toBeFocused();
    await page.goForward();
    await expect(page).toHaveURL(detail);
    await expect(add).toBeVisible();
    await expect(orderEditor(page)).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(list);
    await expect(row).toBeFocused();
    await page.goForward();
    await expect(page).toHaveURL(detail);
    await add.press('Enter');
    await title.fill('New introduction');
    await title.press('Escape');
    await keep.press('Enter');
    await expect(title).toHaveValue('New introduction');

    // Observe the real shell callback, preserving its router push.
    const calls = await page.evaluateHandle(() => {
      const counts = { proceeds: 0 };
      document.addEventListener(
        'sundae:before-navigate',
        (event) => {
          if (event instanceof CustomEvent) {
            const navigation: { proceed: () => void } = event.detail;
            const { proceed } = navigation;
            navigation.proceed = () => {
              counts.proceeds += 1;
              proceed();
            };
          }
        },
        true,
      );
      return counts;
    });
    const account = page.getByRole('button', { name: 'Account menu' });
    const organization = page.getByRole('button', { name: 'Organization settings' });
    await account.click();
    await organization.click();
    await keep.press('Enter');
    await expect(guard).toBeHidden();
    await expect(page).toHaveURL(detail);
    await expect(title).toHaveValue('New introduction');
    expect(await calls.jsonValue()).toEqual({ proceeds: 0 });
    await account.click();
    await organization.click();
    await expect(discard).toBeVisible();
    expect(await calls.jsonValue()).toEqual({ proceeds: 0 });
    await discard.press('Enter');
    await expect(page.getByLabel('Organization name', { exact: true })).toBeVisible();
    expect(await calls.jsonValue()).toEqual({ proceeds: 1 });
    await page.goBack();
    await expect(page).toHaveURL(detail);
    await expect(orderEditor(page)).toBeHidden();
    await expect(page.getByText('No items yet')).toBeVisible();
  });

  test('confirms, corrects and recalls a performance without changing the order or chart', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await page.getByLabel('Service date').fill('2025-03-02');
    await createPlan(page);
    const planUrl = page.url();
    const settings = await publishSong(
      page,
      root,
      '# Verse\n[G]Rehearsed words\n# Chorus\n[G]Finish together',
    );
    await page.goto(planUrl);
    const order = page.getByRole('tabpanel', { name: 'Order' });
    await page.getByRole('button', { name: 'Add item' }).click();
    await orderEditor(page).getByRole('button', { name: 'Add from library' }).click();
    const library = page.getByRole('dialog', { name: 'Add from library' });
    await library.getByRole('button', { name: /Daybreak/u }).click();
    const editor = orderEditor(page);
    await editor.getByRole('button', { name: '2 · Chorus' }).press('Enter');
    await editor.getByRole('button', { name: '2 · Chorus' }).press('Enter');
    await editor.getByLabel('Song leader').selectOption({ label: 'Owner' });
    await editor.getByLabel('Transition to next song').fill('Hold the last chord');
    await editor.getByText('More options').click();
    await editor.getByLabel('Reference recording').fill('http://example.org/song');
    await editor.getByRole('button', { name: 'Save changes' }).click();
    await expect(editor.getByLabel('Reference recording')).toBeFocused();
    await expect(editor.getByLabel('Reference recording')).toHaveAttribute('aria-invalid', 'true');
    await editor.getByLabel('Reference recording').fill('https://example.org/song');
    await editor.getByLabel('Rehearsal resource').fill('https://example.org/part');
    await saveChanges(page);
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect(music).toContainText('Hold the last chord');
    await expect(music.getByRole('link', { name: /Reference recording/u })).toHaveAttribute(
      'rel',
      /noreferrer/u,
    );
    await expect(music.getByRole('heading', { name: 'Chorus' })).toHaveCount(2);
    await expect(music).not.toContainText('Rehearsed words');
    await music.getByRole('button', { name: 'Stage mode' }).click();
    const stage = page.getByRole('dialog');
    await expect(stage.getByRole('heading', { name: 'Chorus' })).toHaveCount(2);
    await page.keyboard.press('ArrowDown');
    await expect(stage.getByRole('heading', { name: 'Chorus' })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Mark service completed/u }).click();
    const report = page.getByRole('dialog');
    await report.getByLabel('Key', { exact: true }).selectOption('D');
    await report.getByRole('button', { name: 'Add unlisted song' }).click();
    await report.getByLabel('Title', { exact: true }).fill('Unplanned hymn');
    await report.getByRole('button', { name: 'Confirm performances' }).click();
    await page.getByRole('button', { name: /Correct completed service/u }).click();
    await expect(report.getByText('Unplanned hymn')).toBeVisible();
    await report.getByLabel('Key', { exact: true }).first().selectOption('E');
    await report.getByRole('button', { name: 'Confirm performances' }).click();
    await expect(report).toBeHidden();
    await page.getByRole('tab', { name: 'Order', exact: true }).click();
    await expect(page.getByRole('article').getByText('G', { exact: true })).toBeVisible();
    await expect(page.getByRole('article')).not.toContainText('Unplanned hymn');
    await page.getByRole('link', { name: 'Music history' }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByText('Out of rotation', { exact: true }).last()).toBeVisible();
    await page.getByText('Past appearances, keys and leaders').press('Enter');
    await expect(page.getByText(/· E · Owner/u)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto(`${root}/north/songs`);
    await page.getByRole('button', { name: 'Music history' }).click();
    await page.getByText('Past appearances, keys and leaders').click();
    await expect(page.getByText(/· E · Owner/u)).toBeVisible();
    await expect(page.getByText('[G]Rehearsed words')).toBeAttached();
    await page.goto(planUrl);
    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    await expect(editor.getByText(/last performed this arrangement in E/u)).toBeVisible();
    await expect(editor.getByLabel('Key', { exact: true })).toHaveValue('G');
    await editor.getByRole('button', { name: 'Use E', exact: true }).press('Enter');
    await expect(editor.getByLabel('Key', { exact: true })).toHaveValue('E');
    await saveChanges(page);
    await page.goto(planUrl);
    await expect(page.getByRole('article').getByText('E', { exact: true })).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Plan sections' })).toHaveAttribute(
      'tabindex',
      '0',
    );
    const notes = page.getByRole('button', { name: 'Notes for Daybreak' });
    await notes.press('Enter');
    await expect(notes).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: 'Resources', exact: true }).click();
    const recording = page.locator('a[href="https://example.org/song"]');
    const resource = page.locator('a[href="https://example.org/part"]');
    await expect(recording.filter({ visible: true })).toHaveCount(2);
    await expect(resource.filter({ visible: true })).toHaveCount(2);
    const resources = recording.or(resource);
    await settings.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(settings.getByRole('button', { name: 'Enable Songs' })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(resources).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('article').getByText('E', { exact: true })).toBeVisible();
    await expect(resources).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Correct completed service/u })).toHaveCount(0);
    const response = await page.request.get(`${root}/north/planner/music-history`);
    expect(response.status()).toBe(404);
    await settings.close();
  });

  test('reopens a plan on a phone and copies the local schedule across daylight saving', async ({
    page,
  }) => {
    test.slow();
    await startPlanning(page);
    const dialog = newPlan(page);
    await expect(dialog.getByLabel('Venue')).toHaveValue('Main hall');
    await dialog.getByLabel('Plan title').fill('Family Sunday');
    await dialog.getByLabel('Scripture').fill('Romans 5');
    await dialog.getByRole('button', { name: 'Add service time' }).click();
    const second = dialog.getByLabel('Service time', { exact: true }).last();
    await expect(second).toBeFocused();
    await second.fill('11:30');
    const rehearsal = dialog.getByRole('button', { name: 'Add rehearsal' });
    await rehearsal.press('Enter');
    await expect(dialog.getByLabel('Date', { exact: true })).toBeFocused();
    await dialog.getByRole('button', { name: 'Remove Rehearsal' }).click();
    await expect(rehearsal).toBeFocused();
    await rehearsal.press('Enter');
    await dialog.getByLabel('Date', { exact: true }).fill('2030-02-27');
    await dialog.getByLabel('Rehearsal', { exact: true }).fill('19:00');
    await dialog.getByRole('button', { name: 'Add arrival' }).click();
    await dialog.getByLabel('Arrival', { exact: true }).fill('09:00');
    await createPlan(page);
    const original = page.url();
    const phone = await page.context().newPage();
    await phone.setViewportSize({ width: 320, height: 720 });
    await phone.goto(original);
    await expect(phone.getByRole('heading', { name: 'Family Sunday' })).toBeVisible();
    await phone.getByRole('button', { name: 'Plan information' }).click();
    await phone.getByRole('button', { name: 'Plan details' }).click();
    await expect(phone.getByText('Rehearsal notes')).toBeVisible();
    await expect(phone.getByText('Romans 5')).toBeVisible();
    await phone.getByRole('button', { name: 'More actions' }).click();
    await phone.getByRole('button', { name: 'Copy plan' }).click();
    const copy = newPlan(phone);
    await expect(copy.getByLabel('Service date')).toHaveValue('2030-03-10');
    await copy.getByRole('button', { name: 'Create plan' }).click();
    await expect(phone).not.toHaveURL(original);
    const article = phone.getByRole('article');
    const expectedTimes = [
      '2030-03-06T19:00',
      '2030-03-10T09:00',
      '2030-03-10T10:00',
      '2030-03-10T11:30',
    ];
    await phone.getByRole('button', { name: 'Plan information' }).click();
    await Promise.all(
      expectedTimes.map(async (value) => {
        await expect(article.locator(`time[datetime="${value}"]`)).toBeVisible();
      }),
    );
    await editPlan(phone);
    const editor = phone.getByRole('dialog', { name: 'Edit plan' });
    expect(
      await editor.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await editor.getByLabel('Title (optional)').clear();
    await savePlan(phone);
    await expect(article.getByRole('heading', { name: 'Sunday worship' })).toBeVisible();
    await changePlanStatus(phone, 'Cancel service');
    await expect(article.getByText('Cancelled')).toBeVisible();
    await changePlanStatus(phone, 'Archive plan');
    await expect(phone).toHaveURL(/tab=archived/u);
    await phone.getByRole('button', { name: 'Back to services' }).click();
    await expect(phone.getByRole('combobox', { name: 'Plan dates' })).toHaveValue('archived');
    await expect(phone.getByRole('row', { name: /Sunday worship.*Cancelled/u })).toBeVisible();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await phone.close();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Family Sunday' })).toBeVisible();
    await expect(page.getByRole('article').getByText('Cancelled')).toHaveCount(0);
  });

  test('recovers an unsaved target after another session archives the plan', async ({ page }) => {
    test.slow();
    await startPlanning(page);
    await createPlan(page);
    const other = await page.context().newPage();
    await other.goto(page.url());
    await page.getByRole('button', { name: 'Edit target length' }).click();
    const editor = orderEditor(page);
    const target = editor.getByLabel(/Target length/u);
    await target.fill('60');

    await changePlanStatus(other, 'Archive plan');
    await expect(other).toHaveURL(/tab=archived/u);
    await other.close();

    await editor.getByRole('button', { name: 'Save changes' }).click();
    await editor.getByRole('button', { name: 'Review latest plan' }).click();
    await expect(target).toBeDisabled();
    await expect(target).toHaveValue('60');
    await editor.getByRole('button', { name: 'Restore plan' }).click();
    await page
      .getByRole('dialog', { name: 'Restore plan' })
      .getByRole('button', { name: 'Restore plan' })
      .click();
    await editor.getByRole('button', { name: 'Reapply changes' }).click();
    await expect(target).toHaveValue('60');
    await saveChanges(page);
    await expect(page.getByText('Target 60 min', { exact: true })).toBeVisible();
  });

  test('retains a stale edit and keeps type defaults separate from existing plans', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await createPlan(page);
    const original = page.url();
    const other = await page.context().newPage();
    await other.goto(original);
    await editPlan(other);
    await other.getByLabel('Theme').fill('Still writing');
    await editPlan(page);
    await page.getByLabel('Theme').fill('A new theme');
    await savePlan(page);
    await other.getByRole('button', { name: 'Save changes' }).click();
    await expect(other.getByRole('alert')).toContainText('Someone saved a newer version');
    await expect(other.getByLabel('Theme')).toHaveValue('Still writing');
    await other.getByRole('button', { name: 'Close', exact: true }).click();
    await other.getByRole('button', { name: 'Discard changes' }).click();
    await expect(other.getByRole('dialog', { name: 'Edit plan' })).toBeHidden();
    await other.getByRole('button', { name: 'Edit target length' }).click();
    await other.getByLabel(/Target length/u).fill('60');
    await other.getByRole('button', { name: 'Save changes' }).click();
    await expect(orderEditor(other)).toContainText('Your edits are still here');
    await expect(other.getByLabel(/Target length/u)).toHaveValue('60');
    await other.getByRole('button', { name: 'Review latest plan' }).click();
    await expect(orderEditor(other)).toContainText('No target length');
    await other.getByRole('button', { name: 'Reapply changes' }).click();
    await expect(other.getByLabel(/Target length/u)).toHaveValue('60');
    await saveChanges(other);
    await other.close();
    await page.getByRole('link', { name: 'Service types' }).click();
    await page.setViewportSize({ width: 390, height: 740 });
    const title = page.getByRole('heading', { name: 'Service types' });
    const details = page.getByText(/Main hall/u);
    await expect(title).toBeVisible();
    expect(await page.getByRole('button', { name: 'Refresh' }).evaluate(topEdge)).toBeGreaterThan(
      await title.evaluate(bottomEdge),
    );
    const attach = page.getByRole('button', { name: 'Attach recurring file' });
    expect(await attach.evaluate(topEdge)).toBeGreaterThan(await details.evaluate(bottomEdge));
    await page.getByRole('button', { name: 'Edit Sunday worship' }).click();
    await page.getByLabel('Venue').fill('Chapel');
    await page.getByRole('button', { name: 'Save service type' }).click();
    await expect(page.getByText(/Chapel/u)).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.getByRole('link', { name: 'Services', exact: true }).click();
    await page.getByRole('button', { name: 'New plan', exact: true }).click();
    await newPlan(page).getByRole('radio', { name: 'Blank plan' }).click();
    await newPlan(page).getByText('More details and schedule').click();
    await expect(page.getByLabel('Venue')).toHaveValue('Chapel');
    await page.keyboard.press('Escape');
    await page.getByRole('combobox', { name: 'Plan dates' }).selectOption('past');
    await expect(page).toHaveURL(/tab=past/u);
    await expect(page.getByRole('combobox', { name: 'Plan dates' })).toBeFocused();
    await page.goto(`${root}/north/planner`);
    await page
      .getByLabel('Service type', { exact: true })
      .selectOption({ label: 'Sunday worship' });
    await expect(page).toHaveURL(/type=/u);
    await expect(page.getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('row', { name: /Sunday worship.*Main hall/u })).toBeVisible();
    const row = page.getByRole('button', { name: 'Open plan' });
    await row.press('Enter');
    await page.getByRole('button', { name: 'Plan details' }).click();
    await expect(page.getByRole('article')).toContainText('Main hall');
    await expect(page.getByRole('article')).toContainText('A new theme');
    await page.setViewportSize({ width: 320, height: 720 });
    const localized = new URL(original);
    localized.pathname = `/fr${localized.pathname}`;
    await page.goto(localized.href);
    await page.getByRole('button', { name: 'Autres actions' }).click();
    await page.getByRole('button', { name: 'Modifier le plan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Modifier le plan' });
    await expect(dialog.getByLabel('Fuseau horaire du culte')).toHaveValue('America/New_York');
    expect(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
  });

  test('shows new plans to readers and blocks other churches and disabled workspaces', async ({
    page: settings,
    browser,
    baseURL,
  }) => {
    test.slow();
    const reader = await browser.newPage();
    const { root, link, saveRole } = await openPlannerRole({ settings, reader, baseURL });
    await saveRole();
    await reader.goto(`${root}/north/planner`);
    await expect(reader.getByRole('row', { name: /Sunday worship.*Main hall/u })).toBeVisible();
    await settings.goto(link);
    await editPlan(settings);
    await settings.getByRole('dialog').getByLabel('Title (optional)').fill('Updated service');
    await savePlan(settings);
    await expect(reader.getByRole('row', { name: /Updated service/u })).toBeVisible();
    await expect(reader.getByRole('button', { name: 'New plan', exact: true })).toHaveCount(0);
    await expect(reader.getByRole('link', { name: 'Templates' })).toHaveCount(0);
    const templates = await reader.request.get(`${root}/north/planner/templates`);
    expect(templates.status()).toBe(404);
    await reader.getByRole('button', { name: 'Open plan' }).click();
    await expect(reader.getByRole('article')).toContainText('Rehearsal notes');
    await expect(reader.getByRole('button', { name: 'More actions' })).toHaveCount(0);
    await expect(reader.getByRole('button', { name: 'Add item' })).toHaveCount(0);
    await expect(reader.getByRole('button', { name: 'Share plan' })).toBeVisible();
    await reader.goto(`${link}&published=1&panel=review`);
    await expect(reader.getByRole('tabpanel', { name: 'Order' })).toBeVisible();
    await expect(reader.getByRole('article')).toContainText('Rehearsal notes');

    await reader.close();
    await settings.goto(`${root}/churches`);
    await enablePlanner(settings, 'South');
    const south = link.replace('/north/', '/south/');
    const otherChurch = await settings.request.get(south);
    expect(otherChurch.status()).toBe(404);
    const page = await settings.context().newPage();
    await page.goto(link);
    await editPlan(page);
    await settings.goto(`${root}/churches`);
    await settings.getByRole('link', { name: 'North', exact: true }).click();
    await settings.getByRole('button', { name: 'Disable Planner' }).click();
    await expect(settings.getByRole('button', { name: 'Enable Planner' })).toBeVisible();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Planner or this plan is unavailable.')).toBeVisible();
    const disabled = await page.request.get(`${root}/north/planner/service-types`);
    expect(disabled.status()).toBe(404);
  });

  test('keeps cancelled plans visible and limits archived plans to archive readers', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const reader = await browser.newPage();
    const settings = await page.context().newPage();
    const { link, member, saveRole } = await openPlannerRole({ settings, reader, baseURL });
    await saveRole();
    await page.goto(link);
    await changePlanStatus(page, 'Cancel service');
    await expect(page.getByRole('article').getByText('Cancelled')).toBeVisible();
    await reader.goto(link);
    const detail = reader.getByRole('article');
    await expect(detail.getByText('Cancelled')).toBeVisible();
    await changePlanStatus(page, 'Archive plan');
    await expect(page).toHaveURL(/tab=archived/u);
    const denied = await reader.request.get(link);
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toContain('Rehearsal notes');
    await member.getByRole('checkbox', { name: 'Read Archived plans' }).check();
    await saveRole();
    await reader.goto(link);
    await expect(detail.getByText('Archived', { exact: true })).toBeVisible();
    await expect(detail.getByText('Cancelled')).toBeVisible();
    await expect(detail.getByRole('button', { name: 'More actions' })).toHaveCount(0);
    await reader.close();
    await settings.close();
  });

  test('separates plan details from order editing and rechecks access mid-edit', async ({
    page: settings,
    browser,
    baseURL,
  }) => {
    test.slow();
    const reader = await browser.newPage();
    const { link, member, saveRole } = await openPlannerRole({ settings, reader, baseURL });
    const write = member.getByRole('checkbox', { name: 'Write Service plans' });
    await write.check();
    await saveRole();
    await reader.goto(link);
    await expect(reader.getByRole('button', { name: 'Add item' })).toHaveCount(0);
    await editPlan(reader);
    const dialog = reader.getByRole('dialog', { name: 'Edit plan' });
    await dialog.getByLabel('Notes').fill('Uncommitted update');
    await write.uncheck();
    await member.getByRole('checkbox', { name: 'Write Order of service' }).check();
    await saveRole();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(reader.getByText('Planner or this plan is unavailable.')).toBeVisible();

    await reader.goto(link);
    await expect(reader.getByRole('article')).toContainText('Rehearsal notes');
    await expect(reader.getByRole('article')).not.toContainText('Uncommitted update');
    await expect(reader.getByRole('button', { name: 'More actions' })).toHaveCount(0);
    await reader.getByRole('button', { name: 'Add item' }).press('Enter');
    await orderEditor(reader).getByLabel('Title', { exact: true }).fill('Unfinished reading');
    await member.getByRole('checkbox', { name: 'Read Service plans' }).uncheck();
    await saveRole();
    await reader.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(reader.getByText('Planner or this plan is unavailable.')).toBeVisible();
    await expect(orderEditor(reader)).toHaveCount(0);
    await expect(reader.getByText('Rehearsal notes')).toHaveCount(0);
    await reader.close();
  });

  test('keeps the saved leader and an unrelated cue when Songs access is revoked mid-edit', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await createPlan(page);
    const planUrl = page.url();
    const guest = await browser.newPage();
    await joinOrganization({ page: guest, ownerPage: page, role: 'member', baseURL });
    await page.goto(`${root}/users`);
    await page.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
    await page.getByRole('switch', { name: 'North' }).click();
    await expect(page.getByRole('switch', { name: 'North' })).toBeChecked();
    await page.goto(`${root}/churches`);
    await openDetails(page, 'North');
    await page.getByRole('button', { name: 'Enable Songs' }).click();
    await expect(page.getByRole('button', { name: 'Disable Songs' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to churches' }).click();
    const member = await openChurchMemberRole(page, 'North');
    await member.getByRole('button', { name: /^Planner /u }).click();
    await member.getByRole('checkbox', { name: 'Read Service plans' }).check();
    await member.getByRole('checkbox', { name: 'Write Order of service' }).check();
    await member.getByRole('checkbox', { name: 'Read Volunteer scheduling' }).check();
    await member.getByRole('button', { name: /^Songs /u }).click();
    const read = member.getByRole('checkbox', { name: 'Read Song library' });
    await read.check();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();

    await guest.goto(planUrl);
    await guest.getByRole('button', { name: 'Add item' }).click();
    const editor = orderEditor(guest);
    await editor.getByLabel('Item type').selectOption('song');
    await editor.getByLabel('Title', { exact: true }).fill('Morning');
    const picker = editor.getByLabel('Song leader');
    await picker.selectOption({ label: 'Owner' });
    await saveChanges(guest);
    const edit = guest.getByRole('button', { name: 'Edit item Morning' });
    await edit.click();
    await picker.selectOption({ label: 'Guest' });
    const cue = editor.getByLabel('Entrance cue');
    await cue.fill('After the reading');
    await read.uncheck();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    // Submit before the editor rechecks its permissions on focus.
    await editor.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(editor.getByText('Check the items and their service times.')).toBeVisible();
    await guest.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(picker).toHaveCount(0);
    await expect(editor.getByText('Owner', { exact: true })).toBeVisible();
    await expect(cue).toHaveValue('After the reading');
    await saveChanges(guest);
    await guest.reload();
    await edit.click();
    await expect(editor.getByText('Owner', { exact: true })).toBeVisible();
    await expect(cue).toHaveValue('After the reading');
    await guest.close();
  });

  test('shares the saved order and keeps an open Stage chart through a key change', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await newPlan(page).getByRole('button', { name: 'Add service time' }).click();
    await newPlan(page).getByLabel('Service time', { exact: true }).last().fill('11:30');
    await createPlan(page);
    const planUrl = page.url();
    const settings = await publishSong(page, root);
    await page.getByRole('button', { name: 'Add to plan' }).click();
    await dialog.getByRole('button', { name: 'Add to plan' }).click();
    await expect(page.getByText('Song added to the plan')).toBeVisible();
    await page.goto(planUrl);
    const order = page.getByRole('tabpanel', { name: 'Order' });
    const edit = orderEditor(page);
    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    await edit.getByLabel(/Duration/u).fill('4:30');
    await saveChanges(page);
    await page.getByRole('button', { name: 'Add item' }).click();
    const item = orderEditor(page);
    await item.getByLabel('Title', { exact: true }).fill('Second welcome');
    await item.getByLabel(/Duration/u).fill('2');
    await item.getByText('More options').click();
    await item.getByLabel('Technical notes').fill('Mic on');
    await item.getByRole('checkbox', { name: '10:00' }).uncheck();
    await saveChanges(page);
    await page.getByRole('button', { name: 'Share plan' }).click();
    const message = dialog.getByLabel('Message for members');
    const body = await message.inputValue();
    const link = body.split('\n').at(-1) ?? '';
    expect(link).toBe(planUrl);
    expect(body).toContain('Sunday worship');
    expect(body).toContain('10:00 · 11:30');
    expect(body).not.toContain('Rehearsal notes');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();

    const reader = await browser.newPage({ viewport: { width: 320, height: 720 } });
    await joinOrganization({ page: reader, ownerPage: page, baseURL, role: 'member' });
    await settings.goto(`${root}/users`);
    await settings.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
    await settings.getByRole('switch', { name: 'North' }).click();
    await expect(settings.getByRole('switch', { name: 'North' })).toBeChecked();
    const ungranted = await reader.request.get(link);
    expect(ungranted.status()).toBe(404);
    await settings.goto(`${root}/churches`);
    const member = await openChurchMemberRole(settings, 'North');
    await member.getByRole('button', { name: /^Planner /u }).click();
    await member.getByRole('checkbox', { name: 'Read Service plans' }).check();
    await member.getByRole('button', { name: /^Songs /u }).click();
    await member.getByRole('checkbox', { name: 'Read Song library' }).check();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();

    await reader.goto(link);
    const article = reader.getByRole('article');
    await expect(article).toContainText('Rehearsal notes');
    await expect(article.getByRole('tab', { name: 'Teams' })).toHaveCount(0);
    await expect(article.getByRole('button', { name: 'Add item' })).toHaveCount(0);
    await expect(article.getByText('G', { exact: true })).toBeVisible();
    await editPlan(page);
    await dialog.getByLabel('Notes').fill('Meet in the choir room');
    const beforeSave = await reader.request.get(link);
    expect(beforeSave.status()).toBe(200);
    const previous = await beforeSave.text();
    expect(previous).toContain('Rehearsal notes');
    expect(previous).not.toContain('Meet in the choir room');
    await savePlan(page);
    // The reader is signed in separately and stays on the same page throughout.
    await expect(article).toContainText('Meet in the choir room');
    await expect(reader).toHaveURL(link);
    await article.getByRole('tab', { name: 'Music' }).click();
    await expect(article).toContainText('[G]Rehearsed words');
    await article.getByRole('button', { name: 'Stage mode' }).click();
    const stage = reader.getByRole('dialog');
    await expect(stage).toContainText('Sounds in G');

    await order.getByRole('button', { name: 'Edit item Daybreak' }).click();
    await edit.getByLabel('Key', { exact: true }).selectOption('D');
    await edit.getByLabel('Entrance cue').fill('Begin after the reading');
    await saveChanges(page);
    const detail = await reader.request.get(link);
    expect(detail.status()).toBe(200);
    const html = await detail.text();
    expect(html).toContain('Meet in the choir room');
    expect(html).toContain('Begin after the reading');
    const list = await reader.request.get(`${root}/north/planner`);
    expect(list.status()).toBe(200);
    const overview = await list.text();
    expect(overview).toContain('Sunday worship');
    expect(overview).not.toContain('Meet in the choir room');
    expect(overview).not.toContain('Begin after the reading');
    await reader.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(stage).toContainText('This plan has changed');
    await expect(stage).toContainText('Sounds in G');
    await reader.keyboard.press('Escape');
    await reader.reload();
    await expect(article).toContainText('Meet in the choir room');
    expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await reader.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: undefined }),
    );
    await article.getByRole('button', { name: 'Share plan' }).click();
    const share = reader.getByRole('dialog');
    const summary = await share.getByLabel('Message for members').inputValue();
    expect(summary).toBe(body);
    await share.getByRole('button', { name: 'Copy link' }).click();
    await expect(share).toContainText('Copy the selected text manually.');
    await reader.keyboard.press('Escape');
    await article.getByRole('tab', { name: 'Music' }).click();
    await expect(article).toContainText('[D]Rehearsed words');
    await reader.evaluate(() => {
      window.print = () => {
        document.title = 'Print requested';
      };
    });
    await article.getByRole('button', { name: 'Print full order' }).click();
    await expect(reader).toHaveTitle('Print requested');
    await reader.emulateMedia({ media: 'print' });
    await expect(article.getByText('Second welcome', { exact: true })).toBeVisible();
    await expect(article.getByText('Mic on')).toBeVisible();
    await expect(
      article.getByText('Begin after the reading').filter({ visible: true }),
    ).toHaveCount(1);
    await expect(article.getByText('11:34:30', { exact: true })).toBeVisible();
    await expect(article.getByText('11:30 – 11:36:30')).toBeVisible();
    await expect(article.getByText('10:00 – 10:04:30')).toBeVisible();
    await expect(article.getByText('D', { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(article.getByText('Meet in the choir room')).toBeVisible();
    await expect(article.getByRole('button', { name: 'Stage mode' })).toBeHidden();
    await reader.emulateMedia({ media: 'screen' });
    await page.goto(`${root}/north/songs`);
    await page.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('button', { name: 'Archive song' }).click();
    await dialog.getByRole('button', { name: 'Archive song' }).click();
    await expect(page.getByText('No songs yet')).toBeVisible();
    await readTranslations(reader, link);
    await expect(reader).toHaveURL(link);
    await article.getByRole('tab', { name: 'Music' }).click();
    await expect(article).toContainText('[D]Rehearsed words');
    await member.getByRole('checkbox', { name: 'Read Song library' }).uncheck();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await reader.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(article).not.toContainText('Rehearsed words');
    const manual = article.getByRole('button', { name: /Daybreak/u });
    await expect(manual.getByText('D', { exact: true })).toBeVisible();
    await expect(article.getByLabel('Capo', { exact: true })).toHaveCount(0);
    await member.getByRole('checkbox', { name: 'Read Service plans' }).uncheck();
    await member.getByRole('button', { name: 'Save role' }).click();
    await expect(member.getByText('Saved', { exact: true })).toBeVisible();
    await reader.getByRole('button', { name: 'Print full order' }).click();
    await expect(reader.getByText('Planner or this plan is unavailable.')).toBeVisible();
    await reader.close();
    await settings.close();
  });

  test('saves and reloads a full order over one MiB through a Server Action', async ({ page }) => {
    test.slow();
    await startPlanning(page);
    await createPlan(page);
    const id = new URL(page.url()).searchParams.get('plan');
    const items = await seedFullOrder(page);
    const editor = orderEditor(page);
    const rows = page.getByRole('button', { name: /^Edit item /u });
    await expect(rows).toHaveCount(items.length);
    await rows.last().click();
    await editor.getByText('More options').click();
    const technical = '音'.repeat(2000);
    await editor.getByLabel('Technical notes').fill(technical);
    const saved = items.map((item, index) =>
      index === items.length - 1 ? { ...item, technical } : item,
    );
    const order = { items: saved, targetMinutes: 60 };
    expect(Buffer.byteLength(JSON.stringify(order))).toBeGreaterThan(1024 * 1024);
    expect(await saveLargeOrder(page)).toContainEqual({ type: 'order', id, version: 2, order });

    await page.reload();
    await expect(rows).toHaveText(saved.map((item) => item.title));
    // The next target edit resubmits every field and the version loaded from the server.
    await page.getByRole('button', { name: 'Edit target length' }).click();
    await editor.getByLabel(/Target length/u).fill('90');
    expect(await saveLargeOrder(page)).toContainEqual({
      type: 'order',
      id,
      version: 3,
      order: { items: saved, targetMinutes: 90 },
    });
  });

  test('times a second-service baptism and reuses an independent order from a template', async ({
    page,
  }) => {
    test.slow();
    await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await newPlan(page).getByRole('button', { name: 'Add service time' }).click();
    await newPlan(page).getByLabel('Service time', { exact: true }).last().fill('11:30');
    await createPlan(page);
    const original = page.url();
    const order = page.getByRole('tabpanel', { name: 'Order' });
    await page.getByRole('button', { name: 'Edit target length' }).click();
    await orderEditor(page)
      .getByLabel(/Target length/u)
      .fill('10');
    await saveChanges(page);
    const item = orderEditor(page);
    async function add(kind: string, title: string) {
      await page.getByRole('button', { name: 'Add item' }).click();
      await item.getByLabel('Item type').selectOption(kind);
      if (title) {
        await item
          .getByLabel(kind === 'reading' ? 'Scripture reference' : 'Title', { exact: true })
          .fill(title);
      }
    }
    await add('general', 'Sound check');
    await item.getByLabel('Section').selectOption('before');
    await item.getByLabel(/Duration/u).fill('5');
    await saveChanges(page);
    await add('heading', 'Gathering');
    await saveChanges(page);
    await add('reading', 'John 3');
    await item.getByLabel(/Duration/u).fill('2');
    await saveChanges(page);
    await add('song', 'Amazing Grace');
    await item.getByLabel('Key').fill('G');
    await item.getByLabel(/Duration/u).fill('3:30');
    await item.getByLabel('Person or role').fill('Worship leader');
    await item.getByText('More options').click();
    await item.getByLabel('Music notes').fill('Piano intro');
    await item.getByLabel('Entrance cue').fill('Lights up');
    await item.getByLabel('Technical notes').fill('Mic 1');
    await saveChanges(page);
    const song = order.getByRole('button', { name: 'Edit item Amazing Grace' });
    await song.press('Alt+ArrowUp');
    await expect(song).toBeFocused();
    const rows = order.getByRole('button', { name: /^Edit item /u });
    await expect(rows.nth(2)).toHaveAccessibleName('Edit item Amazing Grace');
    await song.dragTo(order.getByRole('button', { name: 'Edit item John 3' }));
    await expect(rows.nth(2)).toHaveAccessibleName('Edit item John 3');
    await order.getByRole('button', { name: 'Options for Amazing Grace' }).click();
    await page.getByRole('menuitem', { name: 'Repeat item' }).click();
    await expect(song).toHaveCount(2);
    await order.getByRole('button', { name: 'Options for Amazing Grace' }).last().click();
    await page.getByRole('menuitem', { name: 'Remove item' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove item' }).click();
    await expect(song).toHaveCount(1);
    await add('placeholder', '');
    await item.getByLabel('Section').selectOption('after');
    await item.getByLabel(/Duration/u).fill('1');
    await saveChanges(page);
    await add('general', 'Baptism');
    await item.getByLabel(/Duration/u).fill('8');
    await item.getByRole('checkbox', { name: '10:00' }).uncheck();
    await saveChanges(page);
    await expect(order.getByText('10:00 – 10:05:30')).toBeVisible();
    await expect(order.getByText('11:30 – 11:43:30')).toBeVisible();
    await expect(order.getByText('3:30 over target')).toBeVisible();
    const detail = page.getByRole('article');
    await expect(detail.getByRole('button', { name: 'Edit item Gathering' })).toBeVisible();
    await expect(detail.getByText('09:55').filter({ visible: true })).toBeVisible();
    const baptism = detail.getByRole('row').filter({ hasText: 'Baptism' });
    await expect(baptism.getByText('Not included at 10:00')).toBeAttached();
    await expect(baptism.getByText('11:35:30')).toBeVisible();
    await order.getByRole('button', { name: '11:30 – 11:43:30', exact: true }).click();
    await expect(detail.getByText('Baptism')).toBeVisible();
    await expect(
      detail.getByRole('row').filter({ hasText: 'End of service' }).getByText('11:43:30'),
    ).toBeVisible();
    await detail.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Save as template' }).click();
    await dialog.getByLabel('Template name').fill('Family worship');
    await dialog.getByRole('button', { name: 'Save as template' }).click();
    await expect(page).toHaveURL(/planner\/templates$/u);
    await page.getByRole('button', { name: 'Use template Family worship' }).click();
    await newPlan(page).getByLabel('Service date').fill('2030-03-10');
    await createPlan(page);
    await expect(page).not.toHaveURL(original);
    await expect(detail.getByText('Rehearsal notes')).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 720 });
    await selectService(page, '11:30');
    await expect(detail.getByText('Baptism')).toBeVisible();
    await expect(order.getByRole('combobox').locator('option:checked')).toHaveText('11:30');
    await expect(order.getByText('11:35:30', { exact: true })).toBeVisible();
    expect(await song.evaluate((button) => button.clientWidth)).toBeGreaterThan(180);
    expect(
      await order.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await song.click();
    const editor = orderEditor(page);
    expect(
      await editor.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await editor.getByLabel('Key').fill('D');
    await editor.getByLabel(/Duration/u).fill('4');
    await saveChanges(page);
    await expect(detail.getByText('D', { exact: true })).toBeVisible();
    await expect(detail.getByText('10:00 – 10:06')).toBeVisible();
    await editPlan(page);
    const planDialog = page.getByRole('dialog', { name: 'Edit plan' });
    await planDialog.getByRole('button', { name: 'Remove Service time 11:30' }).click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(planDialog.getByRole('alert')).toContainText('Assign it to another service');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(planDialog).toBeHidden();
    await editPlan(page);
    await dialog.getByLabel('Service time', { exact: true }).last().fill('08:00');
    await savePlan(page);
    await selectService(page, '08:00');
    await expect(detail.getByText('Only 08:00')).toBeVisible();
    await expect(detail.getByText('08:00 – 08:14')).toBeVisible();
    await page.goto(original);
    await expect(detail.getByText('G', { exact: true })).toBeVisible();
    await detail.getByRole('button', { name: 'Notes for Amazing Grace' }).click();
    await expect(detail.getByText('Piano intro')).toBeVisible();
    await expect(detail.getByText('Worship leader').filter({ visible: true })).toHaveCount(1);
    await expect(detail.getByText('Lights up')).toBeVisible();
    await expect(detail.getByText('Mic 1')).toBeVisible();
    await expect(detail.getByText('10:00 – 10:05:30')).toBeVisible();
    const localized = new URL(original);
    localized.pathname = `/fr${localized.pathname}`;
    await page.goto(localized.href);
    await expect(detail.getByText('Dépassement de 3:30')).toBeVisible();
    expect(
      await detail.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await detail.getByRole('button', { name: /Modifier l’élément Amazing Grace/u }).click();
    const french = page.getByRole('dialog', { name: 'Modifier le chant' });
    await expect(french.getByLabel('Tonalité')).toHaveValue('G');
    expect(
      await french.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
  });

  test('rehearses two keys around a service-specific cue and hides charts when Songs closes', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await newPlan(page).getByRole('button', { name: 'Add service time' }).click();
    await newPlan(page).getByLabel('Service time', { exact: true }).last().fill('11:30');
    await createPlan(page);
    const planUrl = page.url();
    const settings = await publishSong(page, root);
    await page.goto(planUrl);
    const order = page.getByRole('tabpanel', { name: 'Order' });
    await page.getByRole('button', { name: 'Add item' }).click();
    await orderEditor(page).getByRole('button', { name: 'Add from library' }).click();
    const library = page.getByRole('dialog', { name: 'Add from library' });
    await library.getByRole('searchbox').fill('Rehearsed');
    await library.getByRole('button', { name: /Daybreak/u }).click();
    await saveChanges(page);
    await order.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('menuitem', { name: 'Repeat item' }).click();
    await expect(order.getByRole('button', { name: 'Edit item Daybreak' })).toHaveCount(2);
    await order.getByRole('button', { name: 'Edit item Daybreak' }).last().click();
    const editor = orderEditor(page);
    await editor.getByLabel('Key', { exact: true }).selectOption('D');
    await editor.getByText('Review versions and chart').click();
    await expect(editor.getByRole('region', { name: 'Preview' })).toContainText(
      '[D]Rehearsed words',
    );
    await saveChanges(page);
    await page.getByRole('button', { name: 'Add item' }).click();
    const item = orderEditor(page);
    await item.getByLabel('Title', { exact: true }).fill('Baptism');
    await item.getByLabel('Entrance cue').fill('Lower lights');
    await item.getByRole('checkbox', { name: '10:00' }).uncheck();
    await saveChanges(page);
    await order.getByRole('button', { name: 'Edit item Baptism' }).press('Alt+ArrowUp');
    await expect(order.getByRole('button', { name: 'Edit item Baptism' })).toBeFocused();

    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect(music).toContainText('Rehearsed words');
    await expect(music).not.toContainText('Baptism');
    await selectService(page, '11:30');
    await expect(music).toContainText('Baptism');
    await music.getByLabel('Capo', { exact: true }).selectOption('2');
    await music.getByRole('button', { name: 'Stage mode' }).click();
    await expect(dialog).toContainText('Capo 2 · Sounds in G');
    await expect(dialog).toContainText('Next · Baptism · Lower lights');
    await page.keyboard.press('ArrowRight');
    await expect(dialog).toContainText('Lower lights');
    await expect(dialog).not.toContainText('Rehearsed words');
    await dialog.getByRole('button', { name: 'Next item' }).press('Enter');
    await expect(dialog).toContainText('Capo 0 · Sounds in D');
    expect(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await page.keyboard.press('Escape');
    await expect(music).toContainText('[D]Rehearsed words');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await settings.getByRole('button', { name: 'Disable Songs' }).click();
    await expect(settings.getByRole('button', { name: 'Enable Songs' })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(music).not.toContainText('Rehearsed words');
    await page.reload();
    await page.getByRole('tab', { name: 'Order' }).click();
    const detail = page.getByRole('article');
    await expect(detail.getByText('Daybreak', { exact: true })).toHaveCount(2);
    await expect(detail.getByText('G', { exact: true })).toBeVisible();
    await expect(detail.getByText('D', { exact: true })).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Import collection' })).toHaveCount(0);
    await settings.close();
  });

  test('adds a chart from Songs, imports a collection and adopts a new revision once', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    await createPlan(page);
    const planUrl = page.url();
    const settings = await publishSong(page, root);
    await settings.close();
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Add to plan' }).click();
    await expect(dialog.getByLabel('Upcoming')).toContainText('Sunday worship');
    await dialog.getByRole('button', { name: 'Add to plan' }).click();
    await expect(page.getByText('Song added to the plan')).toBeVisible();
    await page.getByRole('link', { name: 'Collections' }).click();
    await page.getByRole('button', { name: 'New collection' }).click();
    await dialog.getByLabel('Collection name').fill('Rehearsal');
    await dialog.getByRole('button', { name: 'Create collection' }).click();
    await page.getByRole('button', { name: 'Add from library' }).click();
    await dialog.getByRole('button', { name: /Daybreak/u }).click();
    await expect(dialog).toBeHidden();
    const collection = page.url();
    await page.goto(planUrl);
    await page.getByRole('button', { name: 'Import collection' }).click();
    await expect(dialog.getByLabel('Collection', { exact: true })).toContainText('Rehearsal');
    await dialog.getByRole('button', { name: 'Import collection' }).click();
    await expect(page.getByRole('article').getByText('Daybreak', { exact: true })).toHaveCount(2);

    await page.goto(collection);
    await page.getByRole('button', { name: 'Options for Daybreak' }).click();
    await page.getByRole('menuitem', { name: 'Remove from collection' }).click();
    await expect(page.getByText('No songs yet')).toBeVisible();
    await page.goto(`${root}/north/songs`);
    await page.getByRole('button', { name: 'Edit song' }).click();
    const edit = page.getByRole('form', { name: 'Edit song' });
    await edit.getByRole('button', { name: 'ChordPro source editor' }).click();
    await edit.getByLabel('Lyrics and chords').fill('[G]Updated lyrics');
    await edit.getByRole('button', { name: 'Publish revision' }).click();
    await expect(edit).toBeHidden();

    await page.goto(planUrl);
    await expect(page.getByRole('article').getByText('Daybreak', { exact: true })).toHaveCount(2);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole('button', { name: 'Edit item Daybreak' }).first().click();
    const item = orderEditor(page);
    await item.getByText('Review versions and chart').click();
    await expect(item).toContainText('Rehearsed words');
    await item.getByLabel('Arrangement and version').selectOption({ label: 'Acoustic · v2 · G' });
    await expect(item).toContainText('Updated lyrics');
    await expect(item.getByText('Pinned · Acoustic · v1')).toBeVisible();
    await item.getByRole('button', { name: 'Cancel', exact: true }).press('Enter');
    await expect(item).toBeHidden();
    await page.getByRole('button', { name: 'Edit item Daybreak' }).first().press('Enter');
    await item.getByText('Review versions and chart').press('Enter');
    await expect(item.getByRole('region', { name: 'Preview' })).toContainText('Rehearsed words');
    await item.getByLabel('Arrangement and version').selectOption({ label: 'Acoustic · v2 · G' });
    expect(
      await item.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await item.getByRole('button', { name: 'Use this version' }).click();
    await expect(item.getByText('Pinned · Acoustic · v2')).toBeVisible();
    await saveChanges(page);
    await page.getByRole('tab', { name: 'Music' }).click();
    const music = page.getByRole('tabpanel', { name: 'Music' });
    await expect(music).toContainText('Updated lyrics');
    await music
      .getByRole('button', { name: /Daybreak/u })
      .last()
      .click();
    await expect(music).toContainText('Rehearsed words');
  });
});

test.describe('Planner without Songs', () => {
  test.use({ hasTouch: true });

  test('compares both finishes and reapplies one manual key change after a concurrent save', async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 900 });
    await startPlanning(page);
    const dialog = newPlan(page);
    await dialog.getByLabel('Plan title').fill('Living water');
    await dialog.getByLabel('Service time', { exact: true }).fill('09:00');
    await dialog.getByRole('button', { name: 'Add service time' }).press('Enter');
    await dialog.getByLabel('Service time', { exact: true }).last().fill('11:00');
    await createPlan(page);
    const planUrl = page.url();
    await addItem(page, { title: 'Living hope', key: 'D', duration: '5', leader: 'Maya' });
    await addItem(page, { title: 'Message', duration: '37' });
    await addItem(page, { title: 'Baptism', duration: '8', laterOnly: true });
    await addItem(page, { title: 'Living hope', key: 'D', duration: '8', placement: 'closing' });
    const baptism = page.getByRole('row').filter({ hasText: 'Baptism' });
    await expect(baptism.getByText('—')).toBeVisible();
    await expect(baptism.getByText('Not included at 09:00')).toBeAttached();
    await expect(baptism.getByText('11:42')).toBeVisible();
    const songs = page.getByRole('row').filter({ hasText: 'Living hope' });
    await expect(songs.last()).toContainText('09:42');
    await expect(songs.last()).toContainText('11:50');
    const end = page.getByRole('row').filter({ hasText: 'End of service' });
    await expect(end.getByText('09:50')).toBeVisible();
    await expect(end.getByText('11:58')).toBeVisible();
    const other = await page.context().newPage();
    await other.goto(planUrl);
    const first = page.getByRole('button', { name: /Edit item Living hope/u }).first();
    const editor = orderEditor(page);
    const key = editor.getByLabel('Key', { exact: true });
    // 720 × 450 is the layout viewport of a 1440 × 900 display at 200% zoom.
    /* oxlint-disable no-await-in-loop */
    for (const width of [1440, 1024, 720, 390, 320]) {
      await page.setViewportSize({ width, height: width === 720 ? 450 : 800 });
      await first.press('Enter');
      await expect(key).toHaveValue('D');
      const save = editor.getByRole('button', { name: 'Save changes' });
      await expect(save).toBeInViewport();
      expect(
        await save.evaluate((button) => button.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
      expect(await editor.evaluate((form) => form.scrollWidth <= form.clientWidth)).toBeTruthy();
      await key.press('Escape');
      await expect(first).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    }
    /* oxlint-enable no-await-in-loop */
    await selectService(page, '11:00');
    await expect(end.getByText('11:58')).toBeVisible();
    await selectService(page, '09:00');
    await expect(end.getByText('09:50')).toBeVisible();
    await page.setViewportSize({ width: 1200, height: 380 });
    await first.tap();
    const title = page
      .getByRole('dialog', { name: 'Edit song' })
      .getByLabel('Title', { exact: true });
    await title.tap();
    await expect(title).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(key).toBeFocused();
    await key.fill('E');
    await expect(key).toBeInViewport({ ratio: 1 });
    expect(
      await title.evaluate((field) => field.closest('fieldset')?.parentElement?.clientHeight),
    ).toBeGreaterThanOrEqual(192);
    await expect(editor.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 1 });
    await expect(editor.getByRole('button', { name: 'Save changes' })).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 800 });
    await other
      .getByRole('button', { name: /Edit item Living hope/u })
      .first()
      .press('Enter');
    await orderEditor(other).getByLabel('Entrance cue').fill('Piano first');
    await saveChanges(other);
    await editor.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(key).toHaveValue('E');
    await editor.getByRole('button', { name: 'Review latest plan' }).press('Enter');
    await expect(editor.getByRole('status')).toContainText('Piano first');
    await editor.getByRole('button', { name: 'Reapply changes' }).press('Enter');
    await expect(key).toHaveValue('E');
    await expect(editor.getByLabel('Entrance cue')).toHaveValue('Piano first');
    await saveChanges(page);
    await expect(first).toBeFocused();
    await expect(songs.first().getByText('E', { exact: true })).toBeVisible();
    await expect(songs.last().getByText('D', { exact: true })).toBeVisible();
    const saved = other.getByRole('table');
    await expect(saved.getByText('E', { exact: true })).toHaveCount(1);
    await expect(saved.getByText('D', { exact: true })).toHaveCount(1);
    await other.close();
    await page.getByRole('button', { name: 'Options for Baptism' }).click();
    await page.getByRole('menuitem', { name: 'Remove item' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove item' }).click();
    await expect(page.getByText('09:00 – 09:50')).toBeVisible();
    await expect(page.getByText('11:00 – 11:50')).toBeVisible();
  });

  test('follows a manual service by keyboard and prints all times from Music and Order', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await newPlan(page).getByLabel('Plan title').fill('A new beginning');
    await newPlan(page).getByLabel('Notes').fill('Gather by the lectern');
    await newPlan(page).getByRole('button', { name: 'Add service time' }).click();
    await newPlan(page).getByLabel('Service time', { exact: true }).last().fill('11:30');
    await createPlan(page);
    const article = page.getByRole('article');
    await expect(page.locator('[data-palette="pine"] [data-private] article')).toBeVisible();
    await expect(article.getByRole('button', { name: 'Import collection' })).toHaveCount(0);
    const add = page.getByRole('button', { name: 'Add item' });

    await add.press('Enter');
    const item = orderEditor(page);
    const title = 'Sing together in the morning light and give thanks for another day';
    const cue = 'Wait for the reading to finish, then bring in the choir and the full band.';
    await item.getByLabel('Item type').selectOption('song');
    await expect(item.getByRole('button', { name: 'Add from library' })).toHaveCount(0);
    await item.getByLabel('Title', { exact: true }).fill(title);
    await item.getByLabel('Entrance cue').fill(cue);
    await item.getByLabel('Key').fill('F♯');
    await item.getByLabel(/Duration/u).fill('4:30');
    await saveChanges(page);
    const readings = ['Psalm 23', 'Psalm 24', 'John 10', 'John 11', 'Romans 8', 'Romans 9'];
    // Each save advances the plan version for the next reading.
    /* oxlint-disable no-await-in-loop */
    for (const reading of readings) {
      await add.click();
      await item.getByLabel('Item type').selectOption('reading');
      await item.getByLabel('Scripture reference').fill(reading);
      await item.getByLabel('Person or role').fill('Reader');
      await item.getByLabel(/Duration/u).fill('3');
      await item.getByLabel('Entrance cue').fill('Pause for reflection before the response.');
      await item.getByText('More options').click();
      await item
        .getByLabel('Technical notes')
        .fill('Open the lectern microphone and show the passage.');
      if (reading === 'Romans 9') {
        await item.getByRole('checkbox', { name: '10:00' }).uncheck();
      }
      await saveChanges(page);
    }
    /* oxlint-enable no-await-in-loop */
    await page.getByRole('tab', { name: 'Teams' }).press('Enter');
    await addPosition(page, { name: 'Livestream operator', group: 'Production' });
    await expect(page.getByRole('button', { name: /Livestream operator.*Open/u })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`${root}/north/planner`);
    await expect(page.getByRole('row', { name: /Next.*A new beginning/u })).toBeVisible();
    const row = page.getByRole('button', { name: 'Open plan' });
    await row.press('Enter');
    const back = page.getByRole('button', { name: 'Back to services' });
    await expect(back).toBeFocused();
    await back.press('Enter');
    await expect(row).toBeFocused();
    const plans = page.url();
    await row.press('Enter');
    await expect(article.getByRole('heading', { name: 'A new beginning' })).toBeVisible();
    await article.getByRole('tab', { name: 'Order' }).press('ArrowRight');
    await article.getByRole('tab', { name: 'Teams' }).press('ArrowRight');
    const music = article.getByRole('tabpanel', { name: 'Music' });
    const song = music.getByRole('button', { name: /Sing together/u });
    await expect(song).toContainText(cue);
    await expect(song).toContainText('F♯');
    await expect(music).not.toContainText('Romans 9');
    expect(await song.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await music.getByRole('button', { name: 'Stage mode' }).press('Enter');
    await expect(dialog).toContainText(cue);
    await expect(dialog).toContainText('Next · Psalm 23');
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('heading', { name: 'Psalm 23' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    // A4 and US Letter in portrait at 96 CSS pixels per inch.
    const a4 = { width: 794, height: 1123 };
    const letter = { width: 816, height: 1056 };
    /* oxlint-disable no-await-in-loop */
    for (const panel of ['Music', 'Order']) {
      await page.getByRole('tab', { name: panel, exact: true }).press('Enter');
      await expect(page.getByRole('tabpanel', { name: panel })).toBeVisible();
      await page.emulateMedia({ media: 'print' });
      for (const paper of [a4, letter]) {
        await page.setViewportSize(paper);
        await expect(music).toBeHidden();
        await expect(page.getByRole('button')).toHaveCount(0);
        await expect(page.getByRole('combobox')).toHaveCount(0);
        await expect(page.getByRole('navigation')).toHaveCount(0);
        await expect(article.getByText('Sunday, March 3, 2030')).toBeVisible();
        await expect(article.getByText('America/New York')).toBeVisible();
        await expect(article.getByText('Gather by the lectern')).toBeVisible();
        await expect(
          page
            .getByText(/Livestream operator|Production|of 1 confirmed/u)
            .filter({ visible: true }),
        ).toHaveCount(0);
        const opening = article.getByRole('row').filter({ hasText: title });
        await expect(opening.getByText('10:00', { exact: true })).toBeVisible();
        await expect(opening.getByText('11:30', { exact: true })).toBeVisible();
        await Promise.all(
          [
            ...readings,
            title,
            cue,
            'F♯',
            'Only 11:30',
            '10:04:30',
            '11:34:30',
            '10:07:30',
            '11:37:30',
            '10:10:30',
            '11:40:30',
            '10:13:30',
            '11:43:30',
            '10:16:30',
            '11:46:30',
            '11:49:30',
            '10:19:30',
            '11:52:30',
            '11:30 – 11:52:30',
            '10:00 – 10:19:30',
          ].map(async (text) => {
            await expect(
              article.getByText(text, { exact: true }).filter({ visible: true }),
            ).toHaveCount(1);
          }),
        );
        await expect(
          article.getByText('Pause for reflection before the response.').filter({ visible: true }),
        ).toHaveCount(readings.length);
        await expect(
          article
            .getByText('Open the lectern microphone and show the passage.')
            .filter({ visible: true }),
        ).toHaveCount(readings.length);
        expect(
          await article.evaluate((element) => element.scrollWidth <= element.clientWidth),
        ).toBeTruthy();
      }
      await page.emulateMedia({ media: 'screen' });
    }
    /* oxlint-enable no-await-in-loop */

    await expect(page).toHaveURL(/[?&]panel=order/u);
    await back.press('Enter');
    await expect(page).toHaveURL(plans);
    await expect(page.getByRole('button', { name: 'New plan', exact: true })).toBeVisible();
  });
});

test.describe('Volunteer scheduling', () => {
  test('requests help and replaces a decline on a phone without Songs', async ({
    page,
    browser,
    request,
    baseURL,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await newPlan(page).getByLabel('Plan title').fill('Community Sunday');
    await newPlan(page).getByRole('button', { name: 'Add service time' }).click();
    await newPlan(page).getByLabel('Service time', { exact: true }).last().fill('11:30');
    await newPlan(page).getByRole('button', { name: 'Add rehearsal' }).click();
    await newPlan(page).getByLabel('Date', { exact: true }).fill('2030-02-27');
    await newPlan(page).getByLabel('Rehearsal', { exact: true }).fill('19:00');
    await createPlan(page);
    const planUrl = page.url();
    const reader = await browser.newPage({ viewport: { width: 320, height: 720 } });
    await joinOrganization({ page: reader, ownerPage: page, role: 'member', baseURL });
    const settings = await page.context().newPage();
    await settings.goto(`${root}/users`);
    await settings.getByRole('row').filter({ hasText: 'Guest' }).getByRole('button').click();
    await settings.getByRole('switch', { name: 'North' }).click();
    await expect(settings.getByRole('switch', { name: 'North' })).toBeChecked();
    await settings.goto(`${root}/churches`);
    const role = await openChurchMemberRole(settings, 'North');
    await role.getByRole('button', { name: /^Planner /u }).click();
    await role.getByRole('checkbox', { name: 'Read Service plans' }).check();
    await role.getByRole('button', { name: 'Save role' }).click();
    await expect(role.getByText('Saved', { exact: true })).toBeVisible();
    const inbox = `${root}/north/planner/my-schedule`;
    const forbidden = await reader.request.get(`${root}/north/planner/openings`);
    expect(forbidden.status()).toBe(404);
    const overviewResponse = await reader.goto(
      `${root}/north/planner/overview?from=2030-03-01&to=2030-03-30`,
    );
    await expect(reader.getByRole('link', { name: /Community Sunday/u })).toBeVisible();
    expect(await overviewResponse?.text()).not.toMatch(/Rehearsal notes|musician@/u);
    await expect(reader.getByRole('button', { name: 'Plan multiple services' })).toHaveCount(0);
    await expect(reader.getByRole('heading', { name: 'Volunteer workload' })).toHaveCount(0);
    await reader.getByRole('button', { name: 'Toggle sidebar' }).click();
    const drawer = reader.getByRole('dialog', { name: 'Workspace navigation' });
    await drawer.getByRole('link', { name: 'My schedule', exact: true }).click();
    await expect(reader).toHaveURL(inbox);
    await reader.getByRole('tab', { name: 'Availability' }).press('Enter');
    await reader.getByLabel('Date', { exact: true }).fill('2030-02-27');
    const addDate = reader.getByRole('button', { name: 'Add date' });
    await expect(addDate).toBeEnabled();
    await addDate.press('Enter');
    await expect(reader.getByRole('button', { name: 'Remove 2030-02-27' })).toBeVisible();
    await settings.goto(`${root}/north/planner/service-types`);
    await limitToAssignedPlans(settings);
    await settings.close();
    await page.goto(planUrl);
    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByRole('tab', { name: 'Teams' }).press('Enter');
    await addPosition(page, { name: 'Keys', group: 'Worship', time: '11:30' });
    await page.getByRole('button', { name: /Keys.*Open/u }).press('Enter');
    const picker = page.getByRole('dialog');
    const assign = picker.getByRole('button', { name: 'Assign volunteer' });
    await expect(assign).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 420 });
    await expect(assign).toBeInViewport({ ratio: 1 });
    await picker.getByLabel('Find a volunteer').press('Tab');
    await page.keyboard.press('End');
    const last = picker.getByRole('radio').last();
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(assign).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 740 });
    await picker.getByLabel('Find a volunteer').fill('Missing');
    await expect(picker.getByText('No matching volunteers.')).toBeVisible();
    await picker.getByLabel('Find a volunteer').fill('Guest');
    await picker.getByRole('radio', { name: /Guest/u }).press('Space');
    await expect(picker.getByText('Availability conflict')).toBeVisible();
    await expect(assign).toBeDisabled();
    await picker.getByRole('checkbox', { name: /reviewed these conflicts/u }).press('Space');
    await expect(picker.getByText('No request will be sent yet.')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    const panel = page.getByRole('complementary', { name: /Keys/u });
    await expect(panel.getByLabel('Find a volunteer')).toHaveValue('Guest');
    await expect(panel.getByRole('radio', { name: /Guest/u })).toBeChecked();
    const desktopAssign = panel.getByRole('button', { name: 'Assign volunteer' });
    await expect(desktopAssign).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 1440, height: 500 });
    await expect(desktopAssign).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 740 });
    await expect(picker.getByRole('checkbox', { name: /reviewed these conflicts/u })).toBeChecked();
    await expect(assign).toBeEnabled();
    await assign.press('Enter');
    await expect(picker.getByText('Assigned · unsent')).toBeVisible();
    await picker.getByRole('button', { name: 'Close', exact: true }).press('Enter');
    await expect(
      page.getByRole('heading', { name: '0 of 1 confirmed', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: /Keys.*Guest.*Assigned/u }).press('Enter');
    await reader.reload();
    await expect(reader.getByText('No upcoming requests')).toBeVisible();
    const unsent = await reader.request.get(planUrl);
    expect(unsent.status()).toBe(404);
    await page.getByRole('button', { name: 'Send request' }).press('Enter');
    await expect(page.getByText(/In app only · Email address unverified/u)).toBeVisible();
    await page.getByRole('button', { name: 'Send reminder' }).press('Enter');
    await expect(page.getByText(/Reminder · .*Email address unverified/u)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const response = await reader.goto(inbox);
    expect(await response?.text()).not.toMatch(/Community Sunday|Rehearsal notes/u);
    await expect(reader.getByRole('heading', { name: 'Needs your reply' })).toBeVisible();
    await expect(reader.getByRole('heading', { name: 'Keys' })).toBeVisible();
    await expect(reader.getByText('19:00', { exact: true })).toBeVisible();
    await expect(reader.getByText('11:30', { exact: true })).toBeVisible();
    await expect(reader.getByText('10:00', { exact: true })).toHaveCount(0);
    await expect(reader.getByText(/Reminder ·/u)).toBeVisible();
    await expect(reader.getByRole('button', { name: 'Send verification email' })).toHaveCount(0);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await reader.getByRole('button', { name: 'Open order' }).press('Enter');
    await expect(reader.getByRole('heading', { name: 'Community Sunday' })).toBeVisible();
    await expect(reader.getByRole('article')).toContainText('Rehearsal notes');
    const localized = new URL(inbox);
    const translations = [
      ['fr', 'Accepter'],
      ['sv', 'Tacka ja'],
      ['ru', 'Принять'],
      ['en', 'Accept'],
    ] as const;
    // Keep the same authenticated volunteer and exercise each locale in sequence.
    /* oxlint-disable no-await-in-loop */
    for (const [locale, accept] of translations) {
      localized.pathname = `/${locale}${new URL(inbox).pathname}`;
      await reader.goto(localized.href);
      await expect(reader.getByRole('button', { name: accept, exact: true })).toBeVisible();
      expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
    }
    /* oxlint-enable no-await-in-loop */
    await reader.getByRole('button', { name: 'Decline' }).press('Enter');
    await expect(reader.getByText('Declined', { exact: true })).toBeVisible();
    const declined = await reader.request.get(planUrl);
    expect(declined.status()).toBe(404);
    await page.goto(`${root}/north/planner/openings`);
    await page.getByRole('button', { name: /Keys.*Declined/u }).click();
    await picker.getByRole('radio', { name: /Owner/u }).press('Space');
    await page.getByRole('button', { name: 'Replace volunteer' }).click();
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(picker.getByText('Pending', { exact: true })).toBeVisible();
    await picker.getByRole('button', { name: 'Close', exact: true }).press('Enter');
    await expect(
      page.getByRole('heading', { name: '0 of 1 confirmed', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Keys.*Owner.*Pending/u })).toBeVisible();
    await reader.reload();
    await expect(reader.getByText('No upcoming requests')).toBeVisible();
    await reader.close();
    await page.goto(inbox);
    await page.getByRole('button', { name: 'Accept', exact: true }).press('Enter');
    await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Create private link' }).press('Enter');
    const field = page.getByLabel('Private subscription URL');
    await expect(field).toBeVisible();
    const privateLink = await field.inputValue();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const feed = await request.get(privateLink);
    expect(feed.status()).toBe(200);
    expect(feed.headers()['content-type']).toContain('text/calendar');
    expect(feed.headers()['cache-control']).toContain('private, no-store');
    const ics = await feed.text();
    expect(ics.match(/BEGIN:VEVENT/gu)).toHaveLength(2);
    expect(ics).toContain('DTSTART:20300303T163000Z');
    expect(ics).not.toMatch(/Community Sunday|notes|Guest|Owner|Grace|token=/u);
    await page.getByRole('button', { name: 'Replace private link' }).press('Enter');
    await expect(field).not.toHaveValue(privateLink);
    const replacement = await field.inputValue();
    const obsolete = await request.get(privateLink);
    expect(obsolete.status()).toBe(404);
    await page.getByRole('button', { name: 'Revoke link' }).press('Enter');
    await expect(page.getByText('Subscription revoked')).toBeVisible();
    const revoked = await request.get(replacement);
    expect(revoked.status()).toBe(404);
    expect(revoked.headers()['cache-control']).toContain('no-store');
    await page.goto(`${root}/north/planner/overview?from=2030-03-01&to=2030-03-30`);
    const matrix = page.getByRole('table');
    await expect(matrix.getByText('1 of 1 confirmed', { exact: true })).toBeVisible();
    await expect(matrix.getByRole('link', { name: /Owner.*Confirmed/u })).toBeVisible();
    await page.goto(planUrl);
    await page.getByRole('button', { name: 'Plan information' }).click();
    await expect(page.getByRole('button', { name: '1 of 1 confirmed', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add item', exact: true }).click();
    const add = orderEditor(page);
    await add.getByLabel('Title', { exact: true }).fill('Prelude');
    await add
      .getByLabel('Leader position')
      .selectOption({ label: 'Worship · Keys · 11:30 · Owner' });
    await expect(add.getByLabel('Leader position').locator('option:checked')).toContainText(
      'Owner',
    );
    await saveChanges(page);
    await selectService(page, '11:30');
    await expect(
      page.getByRole('article').getByText('Owner', { exact: true }).filter({ visible: true }),
    ).toHaveCount(1);
    await expect(page.getByLabel('Volunteer for Keys')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Teams' })).toBeVisible();
    await page.goto(`${root}/north/planner/openings`);
    await expect(page.getByText('No unfilled positions')).toBeVisible();
    await page.goto(planUrl);
    await editPlan(page);
    await dialog.getByLabel('Rehearsal', { exact: true }).fill('19:45');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog.getByRole('heading', { name: 'Review time change' })).toBeVisible();
    await expect(dialog.getByText('Owner', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Keys', { exact: true })).toBeVisible();
    await expect(dialog).toContainText('19:00');
    await expect(dialog).toContainText('19:45');
    await expect(dialog.getByRole('checkbox', { name: /Ask affected confirmed/u })).toBeChecked();
    expect(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBeTruthy();
    await dialog.getByRole('button', { name: 'Review 1 request' }).press('Enter');
    await expect(dialog.getByText('1 inbox notification')).toBeVisible();
    await dialog.getByRole('button', { name: 'Save and send 1 request' }).press('Enter');
    await expect(dialog).toBeHidden();
    await page.goto(inbox);
    await expect(page.getByText('19:45', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Keys.*Confirmed/u }).press('Enter');
    await expect(page.getByRole('article').getByText('19:45', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Open order' }).press('Enter');
    await expect(page).toHaveURL(/[?&]service=/u);
    expect(new URL(page.url()).searchParams.get('plan')).toBe(
      new URL(planUrl).searchParams.get('plan'),
    );
    await expect(
      page.getByRole('combobox', { name: 'Service time', exact: true }).locator('option:checked'),
    ).toHaveText('11:30');
    await expect(
      page.getByRole('article').getByText('Prelude', { exact: true }).filter({ visible: true }),
    ).toHaveCount(1);
  });
});

test.describe('Multi-week planning', () => {
  test.use({ hasTouch: true });

  test('reviews a series, copies one item and rotates volunteers by keyboard on a phone', async ({
    page,
  }) => {
    test.slow();
    const root = await startPlanning(page);
    const dialog = page.getByRole('dialog');
    await newPlan(page).getByLabel('Speaker').fill('Anna');
    await newPlan(page).getByLabel('Worship leader').fill('Eli');
    await createPlan(page);
    await page.getByRole('tab', { name: 'Teams' }).press('Enter');
    await addPosition(page, { name: 'Piano' });
    await expect(page.getByRole('button', { name: /Piano.*Open/u })).toBeVisible();
    await page.getByRole('tab', { name: 'Order' }).press('Enter');
    await page.getByRole('button', { name: 'Add item', exact: true }).press('Enter');
    const item = orderEditor(page);
    await item.getByLabel('Item type').selectOption('song');
    await item.getByLabel('Title', { exact: true }).fill('Dawn');
    await item.getByLabel('Key').fill('G');
    await saveChanges(page);
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Save as template' }).click();
    await dialog.getByLabel('Template name').fill('Early');
    await dialog.getByRole('button', { name: 'Save as template' }).click();
    await expect(page).toHaveURL(/planner\/templates$/u);
    await page.getByRole('link', { name: 'Services', exact: true }).press('Enter');
    await page.getByRole('tab', { name: 'Compare weeks' }).press('Enter');
    await expect(page).toHaveURL(`${root}/north/planner/overview`);
    await page.setViewportSize({ width: 320, height: 740 });
    await expect(page.getByRole('button', { name: 'Toggle sidebar' })).toBeVisible();
    const home = page.getByRole('link', { name: 'Go to the workspace' });
    const wordmark = home.locator('[data-slot="wordmark"]');
    const switcher = page.getByRole('button', { name: 'All apps' });
    const homeBox = await home.boundingBox();
    expect(homeBox?.width).toBeGreaterThanOrEqual(44);
    expect(homeBox?.height).toBeGreaterThanOrEqual(44);
    expect(await wordmark.evaluate((logo) => logo.getBoundingClientRect().right)).toBeLessThan(
      await switcher.evaluate((button) => button.getBoundingClientRect().left),
    );
    await page.getByRole('button', { name: 'Plan multiple services' }).press('Enter');
    await newPlan(page).getByRole('radio', { name: 'Template' }).click();
    await newPlan(page).getByLabel('Templates').selectOption({ label: 'Early' });
    await newPlan(page).getByLabel('First service date').fill('2030-03-03');
    await newPlan(page).getByLabel('Dates to review').fill('3');
    await newPlan(page).getByText('More details and schedule').click();
    await newPlan(page).getByLabel('Sermon series').fill('Freedom');
    await newPlan(page).getByLabel('Season').fill('Lent');
    await newPlan(page).getByRole('button', { name: 'Review dates' }).press('Enter');
    await expect(newPlan(page).getByText('Already planned')).toBeVisible();
    await newPlan(page).getByLabel('Theme').first().fill('Exodus');
    await newPlan(page).getByLabel('Scripture').last().fill('Exodus 12');
    expect(await newPlan(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await newPlan(page).getByRole('button', { name: 'Create plans' }).press('Enter');
    const matrix = page.getByRole('table');
    const dates = matrix.getByRole('columnheader').getByRole('link');
    await expect(dates).toHaveCount(1);
    await expect(matrix.getByText('Anna')).toBeVisible();
    const header = page.getByRole('tabpanel', { name: 'Compare weeks' });
    const primary = header.getByRole('button', { name: 'Plan multiple services' });
    const copy = header.getByRole('button', { name: 'Copy selected items' });
    const rotate = header.getByRole('button', { name: 'Rotate volunteers' });
    await expect(copy).toHaveCount(0);
    await expect(rotate).toHaveCount(0);
    await page.getByRole('button', { name: 'Rows' }).press('Enter');
    await page.getByRole('menuitemcheckbox', { name: 'Worship leader' }).press('Enter');
    await page.getByRole('menuitemcheckbox', { name: 'Theme' }).press('Enter');
    await page.keyboard.press('Escape');
    await expect(matrix.getByText('Eli')).toBeVisible();
    const next = page.getByRole('button', { name: 'Next plan', exact: true });
    await next.press('Enter');
    await expect(matrix.getByText('Exodus', { exact: true })).toBeVisible();
    await next.press('Enter');
    await expect(matrix.getByText('Exodus 12')).toBeVisible();
    await expect(matrix.getByText('Ready', { exact: true })).toBeVisible();
    const currentPeriod = new URL(page.url());
    const titles = [
      ['fr', 'Prête'],
      ['ru', 'Готово'],
      ['sv', 'Klar'],
      ['en', 'Ready'],
    ] as const;
    // Keep the period and authenticated editor while navigating between locales.
    /* oxlint-disable no-await-in-loop */
    for (const [locale, status] of titles) {
      const localized = new URL(currentPeriod);
      localized.pathname = `/${locale}${currentPeriod.pathname}`;
      await page.goto(localized.href);
      await expect(dates).toHaveCount(1);
      await expect(matrix.getByText(status, { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
    }
    /* oxlint-enable no-await-in-loop */
    const check = matrix.getByRole('checkbox');
    await check.press('Space');
    await next.press('Enter');
    await expect(check).not.toBeChecked();
    await next.press('Enter');
    await check.press('Space');
    const bar = page.getByRole('region', { name: '2 plans selected' });
    await expect(check).toBeFocused();
    await expect(check).toBeInViewport({ ratio: 1 });
    await expect(bar).toBeInViewport({ ratio: 1 });
    await bar.getByRole('button', { name: /2 plans selected/u }).tap();
    await expect(dialog).toContainText('Mar 3 and Mar 17 · All service times');
    await page.keyboard.press('Escape');
    await expect(copy).toHaveAttribute('title', 'Copy selected items');
    await expect(rotate).toHaveAttribute('title', 'Rotate volunteers');
    const controls = await Promise.all([
      copy.boundingBox(),
      rotate.boundingBox(),
      primary.boundingBox(),
      bar.getByRole('button', { name: 'Clear selection' }).boundingBox(),
      bar.getByRole('button', { name: 'Review requests' }).boundingBox(),
    ]);
    for (const box of controls) {
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await rotate.press('Enter');
    await dialog.getByRole('checkbox', { name: 'Owner' }).press('Space');
    await dialog.getByRole('button', { name: 'Review dates' }).press('Enter');
    await expect(dialog.getByText('Planned changes · 2')).toBeVisible();
    await expect(dialog).not.toContainText('March 10');
    await dialog.getByRole('button', { name: 'Assign volunteers' }).press('Enter');
    await expect(page.getByText('Volunteers assigned · No requests sent')).toBeVisible();
    await expect(page.getByText(/Assigned 2 · Pending 0/u)).toBeVisible();
    await copy.press('Enter');
    await expect(dialog.getByLabel('Copy from')).not.toContainText('2030-03-10');
    await dialog.getByLabel('Copy from').selectOption({ index: 1 });
    await expect(dialog.getByLabel('Append to')).toContainText('2030-03-17');
    await dialog.getByLabel('Append to').selectOption({ index: 1 });
    await dialog.getByRole('checkbox', { name: /Dawn/u }).press('Space');
    await dialog.getByRole('button', { name: 'Append items · 1' }).press('Enter');
    await expect(matrix).toContainText('Keys set · 2/2');
    await bar.getByRole('button', { name: 'Clear selection' }).press('Enter');
    await expect(check).not.toBeChecked();
    await page.getByRole('button', { name: 'Previous plan', exact: true }).press('Enter');
    await expect(matrix).toContainText('Keys set · 1/1');
    await expect(matrix.getByRole('link', { name: 'Open' })).toBeVisible();
    await page.getByRole('button', { name: 'Next period' }).press('Enter');
    await expect(matrix).toHaveCount(0);
    await page.getByRole('button', { name: 'Compare with previous period' }).press('Enter');
    await expect(matrix).toContainText('1 / 3');
    await page.getByRole('button', { name: 'Filters' }).click();
    await page.getByLabel('Sermon series').selectOption({ label: 'Freedom' });
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(matrix).toContainText('1 / 2');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(dates).toHaveCount(2);
    const left = await dates.first().boundingBox();
    const right = await dates.last().boundingBox();
    expect(left?.y).toBe(right?.y);
    const filtered = page.url();
    const piano = matrix.getByRole('row', { name: /Piano/u }).getByRole('link').last();
    await piano.press('Enter');
    await expect(page).toHaveURL(/position=/u);
    expect(filtered + page.url()).not.toMatch(/Freedom|[?&](?:series|season)=/u);
    const assignment = page.getByRole('complementary', { name: 'Piano' });
    await expect(assignment.getByLabel('Find a volunteer')).toBeVisible();
    await expect(assignment).toContainText('Assigned · unsent');
    await page.getByRole('button', { name: 'Back to week comparison' }).click();
    await expect(page).toHaveURL(filtered);
    await expect(dates).toHaveCount(2);
    await expect(piano).toBeFocused();
    const song = matrix
      .getByRole('row', { name: /Opening song/u })
      .getByRole('link')
      .last();
    await song.press('Enter');
    await expect(page).toHaveURL(/item=/u);
    await expect(orderEditor(page).getByLabel('Title', { exact: true })).toHaveValue('Dawn');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Back to week comparison' }).press('Enter');
    await expect(page).toHaveURL(filtered);
    await expect(song).toBeFocused();
    await dates.last().press('Enter');
    await expect(page.getByRole('button', { name: 'Edit item Dawn' })).toHaveCount(2);
    await page.getByRole('button', { name: 'Add item' }).press('Enter');
    await item.getByLabel('Item type').selectOption('placeholder');
    await item.getByText('More options').press('Enter');
    await item.getByLabel('Placement in week comparison').selectOption('response');
    await saveChanges(page);
    await page.getByRole('button', { name: 'Back to week comparison' }).press('Enter');
    const slot = matrix.getByRole('link', { name: 'Add song' });
    await slot.press('Enter');
    await expect(page).toHaveURL(/item=/u);
    await expect(item.getByLabel('Item type')).toHaveValue('placeholder');
    const target = page.url();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Options for Unfilled song slot' }).click();
    await page.getByRole('menuitem', { name: 'Remove item' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove item' }).click();
    await expect(page.getByText(/Removed .* from the order/u)).toBeVisible();
    await page.goto(target);
    await expect(page.getByText('This item is no longer available.')).toBeVisible();
    await expect(item).toBeHidden();
  });
});
