import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { expect } from 'storybook/test';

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
    docs: {
      description: {
        component: `Use Tabs to switch panels on one page. For routes use NavLink from @sundae/design-system/navigation. The wave spans the selected label and repeats every 32px. It moves one cycle in the direction of the switch. Give the tab list an accessible name, keep labels short and let them wrap on a phone.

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

export const Horizontal = meta.story({});
export const Vertical = meta.story({ args: { orientation: 'vertical' } });

async function expectSelectionWave(tab: HTMLElement) {
  const label = tab.ownerDocument.createRange();
  label.selectNodeContents(tab);
  const wave = getComputedStyle(tab, '::after');
  const width = Number(wave.width.replace('px', ''));
  await expect(width).toBeCloseTo(label.getBoundingClientRect().width, 0);
  await expect(wave.maskSize).toBe('32px 7px');
  await expect(wave.maskRepeat).toBe('repeat-x');

  const stage = tab.closest('[data-theme="stage"]') !== null;
  const noMotion = stage || matchMedia('(prefers-reduced-motion: reduce)').matches;
  await expect(wave.transitionProperty).toContain(noMotion ? 'none' : 'mask-position');
}

export const KeyboardNavigation = meta.story({
  async play({ canvas, userEvent }) {
    const first = canvas.getByRole('tab', { selected: true });
    await expectSelectionWave(first);
    await userEvent.click(first);
    await userEvent.keyboard('{ArrowRight}');
    await expect(first).toHaveAttribute('aria-selected', 'false');
    const second = canvas.getByRole('tab', { selected: true });
    await expect(second).toHaveFocus();
    await expectSelectionWave(second);
    await userEvent.keyboard('{ArrowRight}');
    await expect(first).toHaveFocus();
  },
});
