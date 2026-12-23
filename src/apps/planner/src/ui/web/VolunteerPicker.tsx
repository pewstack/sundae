import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Field } from '@sundae/design-system/components/field';
import { Label } from '@sundae/design-system/components/label';
import { RadioGroup, RadioGroupItem } from '@sundae/design-system/components/radio-group';
import { SearchField } from '@sundae/design-system/components/search-field';
import { useEffect, useEffectEvent, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'use-intl';
import type {
  Candidate,
  CandidateAction,
  CandidateRequest,
  Team,
  Volunteer,
} from '../../contracts';
import { Initials, WarningLabels } from './TeamControls';

function hasConflict(person: Volunteer | Candidate): person is Candidate {
  return 'overlap' in person && (person.overlap || person.unavailable);
}

function CandidateList(props: { heading: string; people: (Candidate | Volunteer)[] }) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  if (!props.people.length) {
    return null;
  }
  return (
    <div className="grid min-w-0 gap-1">
      <h4 className="text-heading-4 text-heading">{props.heading}</h4>
      <ul className="divide-y divide-border">
        {props.people.map((person) => {
          const name = person.name || t('unnamed');
          return (
            <li key={person.userId} className="py-0.5">
              <Label className="w-full cursor-pointer gap-3 rounded-sm px-2 py-2 hover:bg-control-hover has-[[aria-checked=true]]:bg-accent">
                <Initials name={name} />
                <span className="grid min-w-0 flex-1 gap-1">
                  <strong className="text-heading-4 text-heading">{name}</strong>{' '}
                  {'lastScheduled' in person && person.lastScheduled && (
                    <span className="text-caption text-subtle-foreground">
                      {t('last_scheduled')}{' '}
                      <time dateTime={person.lastScheduled}>
                        {format.dateTime(new Date(person.lastScheduled), {
                          timeZone: 'UTC',
                          dateStyle: 'medium',
                        })}
                      </time>
                    </span>
                  )}
                  {hasConflict(person) && <WarningLabels warnings={person} />}
                </span>
                <RadioGroupItem value={person.userId} />
              </Label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type PickerProps = {
  people: (Candidate | Volunteer)[];
  hasLookup: boolean;
  current?: string;
  role: string;
  replace: boolean;
  onAssign: (person: Volunteer | Candidate) => void;
};

function sameChoice(current: Volunteer | Candidate, previous: Volunteer | Candidate) {
  if (current.userId !== previous.userId) {
    return false;
  }
  if ('overlap' in current && 'overlap' in previous) {
    return current.overlap === previous.overlap && current.unavailable === previous.unavailable;
  }
  return !('overlap' in current) && !('overlap' in previous);
}

export function VolunteerPicker(props: PickerProps) {
  const t = useTranslations('Planner');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<Volunteer | Candidate>();
  const [reviewed, setReviewed] = useState(false);
  const search = query.trim().toLocaleLowerCase(locale);
  const matches = props.people.filter(
    (person) =>
      person.userId !== props.current &&
      (person.name || t('unnamed')).toLocaleLowerCase(locale).includes(search),
  );
  const selected = choice && matches.find((person) => sameChoice(person, choice));
  if (choice && !selected) {
    setChoice(undefined);
    setReviewed(false);
  }
  const review = selected && hasConflict(selected);
  return (
    <>
      <Field label={t('find_volunteer')}>
        <SearchField
          label={t('find_volunteer')}
          value={query}
          onChange={(value) => {
            setQuery(value);
            setChoice(undefined);
            setReviewed(false);
          }}
        />
      </Field>
      {matches.length ? (
        <RadioGroup
          aria-label={t('volunteer_for', { name: props.role })}
          className="min-w-0 gap-4"
          value={selected?.userId ?? ''}
          onValueChange={(id) => {
            setChoice(matches.find((person) => person.userId === id));
            setReviewed(false);
          }}
        >
          <CandidateList
            heading={t(props.hasLookup ? 'available_people' : 'team')}
            people={matches.filter((person) => !hasConflict(person))}
          />
          <CandidateList heading={t('conflicts')} people={matches.filter(hasConflict)} />
        </RadioGroup>
      ) : (
        <output>{t(search ? 'no_matches' : 'no_candidates')}</output>
      )}
      <div className="sticky bottom-0 grid gap-2 border-t border-border bg-card py-3">
        {review && (
          <Label>
            <Checkbox
              checked={reviewed}
              onCheckedChange={(checked) => {
                setReviewed(checked === true);
              }}
            />
            {t('review_conflicts')}
          </Label>
        )}
        <p className="text-caption text-subtle-foreground">{t('unsent_hint')}</p>
        <Button
          disabled={!selected || (review && !reviewed)}
          onClick={() => {
            if (selected) {
              props.onAssign(selected);
            }
          }}
        >
          {t(props.replace ? 'replace' : 'assign')}
        </Button>
      </div>
    </>
  );
}

// The picker is keyed by position and version. Discard out-of-order replies
// and recheck while open because availability can change without a draft save.
export function useCandidates(props: {
  lookup?: CandidateAction;
  target: CandidateRequest;
  team: Team;
  onVerify: () => Promise<boolean>;
}) {
  const { lookup, team } = props;
  const { id, version, positionId } = props.target;
  const [result, setResult] = useState<{
    team: Team;
    lookup: CandidateAction;
    people: Candidate[] | null | 'failed';
  }>();
  const verify = useEffectEvent(props.onVerify);
  useEffect(() => {
    let request = 0;
    async function refresh() {
      if (!lookup || document.visibilityState !== 'visible') {
        return;
      }
      request += 1;
      const current = request;
      const people = await lookup({ id, version, positionId }).catch(() => 'failed' as const);
      if (current === request) {
        setResult({ team, lookup, people });
        if (!people || people === 'failed') {
          void verify();
        }
      }
    }
    let timer: number | undefined;
    if (lookup) {
      void refresh();
      timer = window.setInterval(refresh, 30_000);
      window.addEventListener('focus', refresh);
    }
    return () => {
      request += 1;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [lookup, id, version, positionId, team]);

  if (!lookup) {
    return team.volunteers;
  }
  return result?.team === team && result.lookup === lookup ? result.people : undefined;
}
