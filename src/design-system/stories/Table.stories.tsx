import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Status } from '@sundae/design-system/components/status';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import preview from '@sundae/storybook/preview';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { storyMessages } from './messages';
import { SongList, team, tones } from './Patterns';

const members = team.filter((person) => person.name !== null);

function TeamTable() {
  const t = useTranslations('Stories');
  const [selected, setSelected] = useState<string[]>([]);
  const allSelected = selected.length === members.length;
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
                setSelected(checked ? members.map((member) => member.name) : []);
              }}
            />
          </TableHead>
          <TableHead>{t('members')}</TableHead>
          <TableHead className="hidden sm:table-cell">{t('role')}</TableHead>
          <TableHead>{t('response')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => {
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
                <div className="flex items-center gap-3">
                  <Avatar className="hidden size-8 sm:inline-flex">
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
        component: `Use Table to compare values across rows. The parts in \`@sundae/design-system/components/table\` accept native table attributes. Give the table a TableCaption or an accessible name. TableHead labels a column by default. Set \`scope="row"\` on a row label.

Hairlines separate rows on both surfaces. Align numeric headings and cells with \`text-end\` and add \`data-numeric\` to values for tabular figures. Use TableFooter for totals. Let longer text wrap and keep related values together with \`whitespace-nowrap\`. Wide tables scroll inside their container.

Use [DataTable](?path=/docs/components-data-display-data-table--docs) when readers need to search, filter, sort or page through records.`,
      },
    },
  },
});

export const WithTotals = meta.story({ render: SongList });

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
  async play({ canvas, globals, userEvent }) {
    const labels = storyMessages(globals.locale).Stories;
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

export const FrenchOnStage = meta.story({
  render: TeamTable,
  globals: { locale: 'fr', theme: 'stage', viewport: { value: 'mobile' } },
  async play({ canvas, canvasElement }) {
    const table = canvas.getByRole('table', { name: storyMessages('fr').Stories.team });
    await expect(table).toHaveStyle({ colorScheme: 'dark' });
    await expect(table.clientWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
});
