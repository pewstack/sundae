import { Status } from '@sundae/design-system/components/status';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { expect } from 'storybook/test';
import type { AvatarDesign } from './avatar/artwork';
import { AvatarEditor } from './avatar/AvatarEditor';
import { Portrait } from './avatar/AvatarOptions';
import { storyMessages } from './messages';

function AvatarPreview() {
  const t = useTranslations('AvatarEditor');
  const common = useTranslations('Stories');
  const [saved, setSaved] = useState<AvatarDesign | null>(null);
  return (
    <div className="grid gap-2">
      <h1 className="text-heading-1 text-heading">{t('create_heading')}</h1>
      <p className="text-subtle-foreground">{t('description')}</p>
      <AvatarEditor initial={saved} onSave={setSaved} />
      {saved && (
        <output className="flex items-center gap-3">
          <Portrait design={saved} alt="" className="size-12 rounded-full" />
          <Status variant="success">{common('saved')}</Status>
        </output>
      )}
    </div>
  );
}

const meta = preview.meta({
  title: 'Templates/Avatar editor',
  tags: ['fictional'],
  parameters: { controls: { disable: true } },
});

export const Create = meta.story({
  render: AvatarPreview,
  async play({ canvas, globals, userEvent }) {
    const t = storyMessages(globals.locale).AvatarEditor;
    const portrait = canvas.getByRole('img', { name: t.preview });
    const initial = portrait.getAttribute('src');
    const undo = canvas.getByRole('button', { name: t.undo });
    await expect(undo).toBeDisabled();
    await userEvent.click(canvas.getByRole('radio', { name: t.options.ivory }));
    await expect(portrait.getAttribute('src')).not.toBe(initial);
    await userEvent.click(undo);
    await expect(portrait.getAttribute('src')).toBe(initial);
    await userEvent.click(canvas.getByRole('button', { name: t.redo }));
    await expect(portrait.getAttribute('src')).not.toBe(initial);
    await userEvent.click(canvas.getByRole('button', { name: t.reset }));
    await expect(portrait.getAttribute('src')).toBe(initial);
  },
});
