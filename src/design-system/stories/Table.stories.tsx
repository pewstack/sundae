import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Card, CardTitle } from '@sundae/design-system/components/card';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Status } from '@sundae/design-system/components/status';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { storyMessages } from './messages';
import { team, tones } from './Team';
import { usage } from './usage';

const songs = [
  { title: 'morning', key: 'G', minutes: 5 },
  { title: 'river', key: 'D', minutes: 4 },
  { title: 'peace', key: 'C', minutes: 5 },
] as const;
const totalMinutes = songs.reduce((sum, song) => sum + song.minutes, 0);

function SongList() {
  const t = useTranslations('Stories');

  return (
    <Card>
      <CardTitle>{t('songs')}</CardTitle>
      <Table aria-label={t('songs')}>
        <TableHeader>
          <TableRow>
            <TableHead>{t('song')}</TableHead>
            <TableHead>{t('key')}</TableHead>
            <TableHead className="text-end">{t('length')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {songs.map((song) => (
            <TableRow key={song.title}>
              <TableHead scope="row">{t(song.title)}</TableHead>
              <TableCell>{song.key}</TableCell>
              <TableCell className="text-end whitespace-nowrap" data-numeric>
                {t('duration', { minutes: song.minutes })}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableHead scope="row" colSpan={2}>
              {t('total')}
            </TableHead>
            <TableCell className="text-end whitespace-nowrap" data-numeric>
              {t('duration', { minutes: totalMinutes })}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </Card>
  );
}

function TeamTable() {
  const t = useTranslations('Stories');
  const [selected, setSelected] = useState<string[]>([]);
  const allSelected = selected.length === team.length;
  const partiallySelected = selected.length > 0 && !allSelected;

  return (
    <Table>
      <TableCaption>{t('team')}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>
            <Checkbox
              aria-label={t('select_all_members')}
              checked={partiallySelected ? 'indeterminate' : allSelected}
              onCheckedChange={(checked) => {
                setSelected(checked ? team.map((member) => member.name) : []);
              }}
            />
          </TableHead>
          <TableHead>{t('members')}</TableHead>
          <TableHead className="hidden sm:table-cell">{t('role')}</TableHead>
          <TableHead>{t('response')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {team.map((member) => {
          const checked = selected.includes(member.name);
          return (
            <TableRow key={member.name} data-state={checked ? 'selected' : undefined}>
              <TableCell>
                <Checkbox
                  aria-label={t('select_member', { name: member.name })}
                  checked={checked}
                  onCheckedChange={(next) => {
                    setSelected(
                      next
                        ? [...selected, member.name]
                        : selected.filter((name) => name !== member.name),
                    );
                  }}
                />
              </TableCell>
              <TableHead scope="row">
                <div className="flex items-center gap-2">
                  <Avatar className="hidden sm:inline-flex">
                    <AvatarImage src={member.art} alt="" />
                  </Avatar>
                  <div>
                    {member.name}
                    <span className="block text-caption font-normal text-subtle-foreground sm:hidden">
                      {t(member.role)}
                    </span>
                  </div>
                </div>
              </TableHead>
              <TableCell className="hidden sm:table-cell">{t(member.role)}</TableCell>
              <TableCell className="whitespace-nowrap">
                <Status variant={tones[member.status]}>{t(member.status)}</Status>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

const meta = preview.meta({
  title: 'Components/Data display/Table',
  component: Table,
  tags: ['visual'],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: `Use Table for comparisons and [Data table](?path=/docs/components-data-display-data-table--docs) for sorting, filters or pagination. Give the table a caption or an accessible name. Mark row labels with \`scope="row"\` and align numeric values with \`text-end\` and \`data-numeric\`.`,
      },
    },
  },
});

export const WithTotals = meta.story({
  parameters: usage(`import {
  Table, TableBody, TableCell, TableFooter, TableHead, TableRow,
} from '@sundae/design-system/components/table';

<Table aria-label={t('songs')}>
  <TableBody>
    <TableRow>
      <TableHead scope="row">{t('morning')}</TableHead>
      <TableCell data-numeric>{t('duration', { minutes: 5 })}</TableCell>
    </TableRow>
  </TableBody>
  <TableFooter>
    <TableRow>
      <TableHead scope="row">{t('total')}</TableHead>
      <TableCell data-numeric>{t('duration', { minutes: 5 })}</TableCell>
    </TableRow>
  </TableFooter>
</Table>;`),
  render: SongList,
});

export const RowSelection = meta.story({
  render: TeamTable,
  parameters: {
    docs: {
      description: {
        story:
          'Use a labeled checkbox for selection. Set `data-state="selected"` on the matching TableRow to highlight it. The header checkbox shows a mixed state when only some rows are selected.',
      },
    },
  },
  async play({ canvas, userEvent }) {
    const labels = storyMessages().Stories;
    const all = canvas.getByRole('checkbox', { name: labels.select_all_members });
    await userEvent.click(all);
    await expect(all).toBeChecked();
    await userEvent.click(all);
    await userEvent.tab();
    await userEvent.keyboard(' ');
    await expect(all).toBePartiallyChecked();
    const first = canvas.getByRole('row', { name: (name) => name.includes(team[0].name) });
    await expect(first).toHaveAttribute('data-state', 'selected');
  },
});

export const StageMobile = meta.story({
  tags: ['!dev', '!autodocs'],
  render: TeamTable,
  globals: { theme: 'stage', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement }) {
    const table = canvas.getByRole('table', { name: storyMessages().Stories.team });
    await expect(table).toHaveStyle({ colorScheme: 'dark' });
    await expect(table.clientWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});
