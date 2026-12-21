import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { expect } from 'storybook/test';
import { usage } from './usage';

function ServiceTabs(props: React.ComponentProps<typeof Tabs>) {
  const t = useTranslations('Stories');
  return (
    <Tabs {...props}>
      <TabsList aria-label={t('service')}>
        <TabsTrigger value="order">{t('order')}</TabsTrigger>
        <TabsTrigger value="songs">{t('songs')}</TabsTrigger>
        <TabsTrigger value="team" disabled>
          {t('team')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="order">{t('section_time', { start: '10:00', minutes: 60 })}</TabsContent>
      <TabsContent value="songs">{t('no_songs')}</TabsContent>
    </Tabs>
  );
}

const meta = preview.meta({
  parameters: {
    controls: { include: ['orientation'] },
    docs: {
      description: {
        component: `Use Tabs to switch panels on one page. For routes use NavLink from @sundae/design-system/navigation. The wave reaches toward the next label before its trailing edge follows. It repeats every 32px. Give the tab list an accessible name, keep labels short and let them wrap on a phone.

Use Left and Right for horizontal tabs, Up and Down for vertical tabs. Arrow keys skip disabled panels. Tab moves into the selected panel.`,
      },
    },
  },
  title: 'Components/Navigation/Tabs',
  component: Tabs,
  args: { defaultValue: 'order', orientation: 'horizontal' },
  argTypes: { orientation: { control: 'radio', options: ['horizontal', 'vertical'] } },
  render: ServiceTabs,
});

export const Horizontal = meta.story({
  parameters: usage(`import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';

<Tabs defaultValue="order">
  <TabsList aria-label={t('service')}>
    <TabsTrigger value="order">{t('order')}</TabsTrigger>
    <TabsTrigger value="songs">{t('songs')}</TabsTrigger>
  </TabsList>
  <TabsContent value="order">{t('service')}</TabsContent>
  <TabsContent value="songs">{t('no_songs')}</TabsContent>
</Tabs>;`),
});
export const Vertical = meta.story({ args: { orientation: 'vertical' } });

function selectionWave(tab: HTMLElement) {
  const wave = tab.querySelector<HTMLElement>('[data-slot="tabs-wave"]');
  if (!wave) {
    throw new Error('Missing tab underline');
  }
  return wave;
}

async function expectSelectionWave(tab: HTMLElement) {
  const wave = selectionWave(tab);
  const label = tab.ownerDocument.createRange();
  label.selectNodeContents(tab);
  label.setEndBefore(wave);
  const bounds = label.getBoundingClientRect();
  await expect(wave).toBeVisible();
  await expect(wave.getBoundingClientRect().left).toBeCloseTo(bounds.left, 0);
  await expect(wave.getBoundingClientRect().width).toBeCloseTo(bounds.width, 0);
  await expect(getComputedStyle(wave).maskSize).toBe('32px 7px');
  await expect(getComputedStyle(wave).maskRepeat).toBe('repeat-x');
}

async function expectCrawl(wave: HTMLElement, start: DOMRect) {
  const stage = wave.closest('[data-theme="stage"]');
  if (stage || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await expect(wave.getAnimations()).toHaveLength(0);
    return;
  }
  const [motion] = wave.getAnimations();
  if (!motion) {
    throw new Error('Missing tab underline animation');
  }
  const duration = Number(motion.effect?.getTiming().duration);
  motion.pause();
  motion.currentTime = duration * 0.125;
  const reach = wave.getBoundingClientRect();
  motion.currentTime = duration * 0.5;
  const midway = wave.getBoundingClientRect();
  motion.currentTime = duration * 0.875;
  const follow = wave.getBoundingClientRect();
  motion.currentTime = 0;
  motion.play();
  await motion.finished;
  const end = wave.getBoundingClientRect();
  const front = end.left > start.left ? 'right' : 'left';
  const tail = front === 'right' ? 'left' : 'right';
  await expect(reach[tail]).toBeCloseTo(start[tail], 0);
  await expect(reach.width).toBeGreaterThan(start.width);
  const tailTravel = Math.abs(end[tail] - start[tail]);
  await expect(Math.abs(midway[tail] - start[tail])).toBeGreaterThan(tailTravel * 0.25);
  await expect(follow[front]).toBeCloseTo(end[front], 0);
  await expect(follow.width).toBeGreaterThan(end.width);
}

export const KeyboardNavigation = meta.story({
  tags: ['!dev', '!autodocs'],
  async play({ canvas, userEvent }) {
    const first = canvas.getByRole('tab', { selected: true });
    await expectSelectionWave(first);
    const start = selectionWave(first).getBoundingClientRect();
    await userEvent.click(first);
    await userEvent.keyboard('{ArrowRight}');
    await expect(first).toHaveAttribute('aria-selected', 'false');
    const second = canvas.getByRole('tab', { selected: true });
    await expect(second).toHaveFocus();
    const wave = selectionWave(second);
    await expectCrawl(wave, start);
    await expectSelectionWave(second);
    const returning = wave.getBoundingClientRect();
    await userEvent.keyboard('{ArrowRight}');
    await expect(first).toHaveFocus();
    await expectCrawl(selectionWave(first), returning);
  },
});
