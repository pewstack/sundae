import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@sundae/design-system/components/accordion';
import { Avatar, AvatarFallback, AvatarImage } from '@sundae/design-system/components/avatar';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Card, CardAction, CardHeader, CardTitle } from '@sundae/design-system/components/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/design-system/components/item';
import { Progress } from '@sundae/design-system/components/progress';
import { Status } from '@sundae/design-system/components/status';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import gathering from '@sundae/first-light/gathering.svg';
import amelia from '@sundae/first-light/portrait-ab.svg';
import daniel from '@sundae/first-light/portrait-dp.svg';
import lea from '@sundae/first-light/portrait-lm.svg';
import maya from '@sundae/first-light/portrait-mp.svg';
import noah from '@sundae/first-light/portrait-nw.svg';
import sending from '@sundae/first-light/sending.svg';
import word from '@sundae/first-light/word.svg';
import { ListFilterIcon, UserRoundIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

const plan = [
  {
    title: 'gathering',
    art: gathering,
    start: '10:00',
    duration: 15,
    items: [
      { time: '10:00', label: 'welcome', minutes: 3 },
      { time: '10:03', label: 'morning', minutes: 5, key: 'G' },
      { time: '10:08', label: 'river', minutes: 4, key: 'D' },
      { time: '10:12', label: 'prayer', minutes: 3 },
    ],
  },
  {
    title: 'word',
    art: word,
    start: '10:15',
    duration: 30,
    items: [
      { time: '10:15', label: 'reading', minutes: 5 },
      { time: '10:20', label: 'message', minutes: 25 },
    ],
  },
  {
    title: 'sending',
    art: sending,
    start: '10:45',
    duration: 15,
    items: [
      { time: '10:45', label: 'peace', minutes: 5, key: 'A' },
      { time: '10:50', label: 'blessing', minutes: 10 },
    ],
  },
] as const;

export function OrderOfService() {
  const t = useTranslations('Stories');

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3">
          {t('order')}
          <Badge className="rounded-sm">{t('duration', { minutes: 60 })}</Badge>
        </CardTitle>
      </CardHeader>
      <Accordion type="multiple" defaultValue={['gathering']}>
        {plan.map((section) => (
          <AccordionItem key={section.title} value={section.title}>
            <AccordionTrigger>
              <span
                aria-hidden="true"
                className="size-11 shrink-0 bg-contain bg-center bg-no-repeat"
                style={{ backgroundImage: `url("${section.art}")` }}
              />
              <span className="grid gap-0.5">
                <span className="text-heading-3">{t(section.title)}</span>
                <span className="text-caption font-normal text-muted-foreground" data-numeric>
                  {t('section_time', { start: section.start, minutes: section.duration })}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <Timeline>
                {section.items.map((item) => (
                  <TimelineItem key={item.time} highlighted={'key' in item}>
                    <time>{item.time}</time>
                    {'key' in item ? (
                      <span className="font-semibold text-primary">
                        {t(item.label)}{' '}
                        <Badge className="ms-1 rounded-xs px-1 py-0" variant="outline">
                          {item.key}
                        </Badge>
                      </span>
                    ) : (
                      <span className="font-medium">{t(item.label)}</span>
                    )}
                    <span
                      className="ms-auto shrink-0 text-caption text-muted-foreground"
                      data-numeric
                    >
                      {t('duration', { minutes: item.minutes })}
                    </span>
                  </TimelineItem>
                ))}
              </Timeline>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Card>
  );
}

export const team = [
  { name: 'Amelia Brooks', art: amelia, role: 'leader', status: 'accepted' },
  { name: 'Daniel Park', art: daniel, role: 'guitar', status: 'accepted' },
  { name: 'Léa Martin', art: lea, role: 'keys', status: 'waiting' },
  { name: 'Noah Wilson', art: noah, role: 'speaker', status: 'accepted' },
  { name: 'Maya Patel', art: maya, role: 'reader', status: 'declined' },
  { name: null, art: null, role: 'sound', status: 'open' },
] as const;
export const tones = {
  accepted: 'success',
  waiting: 'warning',
  declined: 'destructive',
  open: 'neutral',
} as const;

export function ServingTeam() {
  const t = useTranslations('Stories');
  const [filter, setFilter] = useState('all');
  const count = team.filter((person) => person.status === 'accepted').length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3">
          {t('team')}
          <span
            className="inline-flex items-center gap-1.5 text-caption tracking-normal text-muted-foreground"
            data-numeric
          >
            <Progress aria-label={t('accepted')} variant="ring" value={count} max={team.length} />
            {count}/{team.length}
          </span>
        </CardTitle>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant={filter === 'all' ? 'ghost' : 'secondary'}
                size="icon"
                aria-label={t('filter')}
              >
                <ListFilterIcon aria-hidden="true" className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuRadioGroup value={filter} onValueChange={setFilter}>
                {(['all', 'accepted', 'waiting', 'declined', 'open'] as const).map((value) => (
                  <DropdownMenuRadioItem key={value} value={value}>
                    {t(value)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>
      <ItemGroup>
        {team
          .filter((person) => filter === 'all' || person.status === filter)
          .map((person) => (
            <Item key={person.role}>
              <Avatar aria-hidden="true">
                {person.art ? (
                  <AvatarImage alt="" src={person.art} />
                ) : (
                  <AvatarFallback className="rounded-full border border-dashed border-input bg-background">
                    <UserRoundIcon className="size-4" />
                  </AvatarFallback>
                )}
              </Avatar>
              <ItemContent>
                <ItemTitle>{person.name ?? t('vacant')}</ItemTitle>
                <ItemDescription>{t(person.role)}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Status variant={tones[person.status]}>{t(person.status)}</Status>
              </ItemActions>
            </Item>
          ))}
      </ItemGroup>
    </Card>
  );
}

const songs = plan.flatMap((section) => section.items.filter((item) => 'key' in item));
const totalMinutes = songs.reduce((sum, song) => sum + song.minutes, 0);

export function SongList() {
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
            <TableRow key={song.label}>
              <TableHead scope="row">{t(song.label)}</TableHead>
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
