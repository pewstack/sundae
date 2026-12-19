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
import amelia from '@sundae/first-light/portrait-ab.svg';
import daniel from '@sundae/first-light/portrait-dp.svg';
import lea from '@sundae/first-light/portrait-lm.svg';
import maya from '@sundae/first-light/portrait-mp.svg';
import noah from '@sundae/first-light/portrait-nw.svg';
import { ListFilterIcon, UserRoundIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { plan, songs } from './ServicePlan';

type PlanItem = (typeof plan)[number]['items'][number];

function SongTitle(props: {
  index: Extract<PlanItem, { song: number }>['song'];
  onSelect?: (index: number) => void;
}) {
  const song = songs[props.index];
  const t = useTranslations('Stories');
  const title = (
    <>
      {t(song.title)}{' '}
      <Badge className="ms-1 rounded-xs border border-border bg-field px-1.5 py-0 align-middle text-subtle-foreground">
        {song.key}
      </Badge>
    </>
  );
  return props.onSelect ? (
    <button
      type="button"
      className="min-h-6 cursor-pointer text-start font-semibold text-balance text-primary hover:underline pointer-coarse:min-h-11"
      onClick={() => {
        props.onSelect?.(props.index);
      }}
    >
      {title}
    </button>
  ) : (
    <span className="font-semibold text-balance text-primary">{title}</span>
  );
}

export function OrderOfService(props: {
  currentSong?: number;
  onSelectSong?: (index: number) => void;
}) {
  const t = useTranslations('Stories');

  return (
    <Card className="gap-1 2xl:gap-1.5">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3">
          {t('order')}
          <Badge className="rounded-sm">{t('duration', { minutes: 60 })}</Badge>
        </CardTitle>
      </CardHeader>
      <Accordion type="multiple" defaultValue={plan.map((section) => section.title)}>
        {plan.map((section) => (
          <AccordionItem key={section.title} value={section.title}>
            <AccordionTrigger className="gap-2.5 py-timeline-gap data-[state=open]:text-foreground hover:data-[state=open]:text-primary 2xl:gap-3 2xl:pe-1.5 2xl:[&>svg]:size-5">
              <span
                aria-hidden="true"
                className="size-9 shrink-0 bg-contain bg-center bg-no-repeat 2xl:size-11"
                style={{ backgroundImage: `url("${section.art}")` }}
              />
              <span className="grid">
                <span
                  className="text-heading-3 data-[current=true]:text-primary"
                  data-current={section.items.some(
                    (item) => 'song' in item && item.song === props.currentSong,
                  )}
                >
                  {t(section.title)}
                </span>
                <span className="text-caption font-normal text-muted-foreground" data-numeric>
                  {t('section_time', { start: section.start, minutes: section.duration })}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-timeline-gap">
              <Timeline aria-label={t(section.title)}>
                {section.items.map((item) => (
                  <TimelineItem key={item.time} highlighted={'song' in item}>
                    <time>{item.time}</time>
                    {'song' in item ? (
                      <SongTitle index={item.song} onSelect={props.onSelectSong} />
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
    <Card className="gap-1 2xl:gap-1.5">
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
        <CardAction className="row-span-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant={filter === 'all' ? 'ghost' : 'secondary'}
                size="icon"
                aria-label={t('filter')}
              >
                <ListFilterIcon aria-hidden="true" className="size-5 2xl:size-6" />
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
            <Item key={person.role} className="py-2 pe-1 2xl:min-h-16 2xl:gap-x-3.5">
              <Avatar
                aria-hidden="true"
                className="size-8 data-[role=keys]:bg-danger-soft data-[role=speaker]:bg-info-soft 2xl:size-10"
                data-role={person.role}
              >
                {person.art ? (
                  <AvatarImage alt="" src={person.art} />
                ) : (
                  <AvatarFallback className="rounded-full border border-dashed border-input bg-sheet text-muted-foreground">
                    <UserRoundIcon className="size-4 2xl:size-5" />
                  </AvatarFallback>
                )}
              </Avatar>
              <ItemContent>
                <ItemTitle className="leading-tight">{person.name ?? t('vacant')}</ItemTitle>
                <ItemDescription className="mt-0 leading-tight">{t(person.role)}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Status
                  className="text-caption font-medium data-[variant=neutral]:text-muted-foreground [&_svg]:size-[1.05em]"
                  variant={tones[person.status]}
                >
                  {t(person.status)}
                </Status>
              </ItemActions>
            </Item>
          ))}
      </ItemGroup>
    </Card>
  );
}

const songItems = plan.flatMap((section) => section.items.filter((item) => 'song' in item));
const totalMinutes = songItems.reduce((sum, song) => sum + song.minutes, 0);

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
          {songItems.map((item) => (
            <TableRow key={item.time}>
              <TableHead scope="row">{t(songs[item.song].title)}</TableHead>
              <TableCell>{songs[item.song].key}</TableCell>
              <TableCell className="text-end whitespace-nowrap" data-numeric>
                {t('duration', { minutes: item.minutes })}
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
