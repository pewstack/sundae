import { Alert } from '@sundae/design-system/components/alert';
import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Button } from '@sundae/design-system/components/button';
import { Card, CardHeader, CardTitle } from '@sundae/design-system/components/card';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@sundae/design-system/components/item';
import { Label } from '@sundae/design-system/components/label';
import { Progress } from '@sundae/design-system/components/progress';
import { Skeleton } from '@sundae/design-system/components/skeleton';
import { UsersIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { team } from './Patterns';

const people = team.filter((person) => person.name !== null);

function DirectoryLoading() {
  const t = useTranslations('Stories');
  return (
    <div className="grid gap-3">
      <output>{t('loading_people')}</output>
      {people.map((person) => (
        <div key={person.name} className="flex items-center gap-3">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="w-1/3" />
        </div>
      ))}
    </div>
  );
}

export function Directory(props: {
  mode?: 'check-in' | 'loading' | 'error';
  initialSearch?: string;
}) {
  const t = useTranslations('Stories');
  const [query, setQuery] = useState(props.initialSearch ?? '');
  const [present, setPresent] = useState<string[]>([]);
  const matches = people.filter((person) =>
    person.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const attendance = props.mode === 'check-in';
  return (
    <Card className="gap-2">
      <CardHeader className="flex flex-wrap gap-2">
        <CardTitle>{attendance ? t('check_ins') : t('people')}</CardTitle>
        {attendance && (
          <div className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <Progress
              variant="ring"
              aria-label={t('checked_in')}
              value={present.length}
              max={people.length}
            />
            <output data-numeric>
              {t('progress_count', {
                count: present.length,
                total: people.length,
              })}
            </output>
          </div>
        )}
      </CardHeader>
      <Field label={t('search')}>
        <Input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      </Field>
      {props.mode === 'loading' && <DirectoryLoading />}
      {props.mode === 'error' && <Alert variant="destructive">{t('load_error')}</Alert>}
      {(!props.mode || attendance) && (
        <ItemGroup>
          {matches.map((person) => (
            <Item key={person.name}>
              <Avatar>
                <AvatarImage src={person.art} alt="" />
              </Avatar>
              <ItemContent>
                <ItemTitle>{person.name}</ItemTitle>
                <ItemDescription>{t(person.role)}</ItemDescription>
              </ItemContent>
              {attendance && (
                <ItemActions>
                  <Label>
                    <Checkbox
                      aria-label={t('mark_present', { name: person.name })}
                      checked={present.includes(person.name)}
                      onCheckedChange={(checked) => {
                        setPresent(
                          checked
                            ? [...present, person.name]
                            : present.filter((name) => name !== person.name),
                        );
                      }}
                    />
                    {t('checked_in')}
                  </Label>
                </ItemActions>
              )}
            </Item>
          ))}
          {matches.length === 0 && (
            <li>
              <Empty>
                <UsersIcon aria-hidden="true" />
                <EmptyTitle>{t('no_matches')}</EmptyTitle>
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery('');
                  }}
                >
                  {t('reset_search')}
                </Button>
              </Empty>
            </li>
          )}
        </ItemGroup>
      )}
    </Card>
  );
}
