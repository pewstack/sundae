'use client';

import { Alert } from '@sundae/design-system/components/alert';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@sundae/design-system/components/alert-dialog';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from '@sundae/design-system/components/dropdown-menu';
import { ChevronDownIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { OrganizationActions, OrganizationSummary } from '../../contracts';
import { OrganizationMark } from './OrganizationLogo';

type Choice = { create: true } | { id: string };

export function OrganizationSwitcher(props: {
  organizations: OrganizationSummary[];
  active?: OrganizationSummary;
  requestSwitch: (proceed: () => Promise<void>, confirm: () => void) => Promise<void>;
  disabled: boolean;
  setActive: OrganizationActions['setActive'];
  onCreate: () => void;
}) {
  const t = useTranslations('Organization');
  const [choice, setChoice] = useState<Choice>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function select(next: Choice) {
    setFailed(false);
    if ('create' in next) {
      props.onCreate();
      return;
    }
    setPending(true);
    try {
      const result = await props.setActive(next.id);
      setFailed(!!result.error);
    } catch {
      setFailed(true);
    }
    setPending(false);
  }

  async function request(next: Choice) {
    await props.requestSwitch(
      async () => {
        await select(next);
      },
      () => {
        setChoice(next);
      },
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="w-auto max-w-48 min-w-0 shrink-0 gap-1.5 px-2 text-label sm:max-w-72"
            disabled={props.disabled}
            loading={pending}
            aria-label={t('switch_organization', {
              name: props.active?.name ?? t('organizations_heading'),
            })}
          >
            <span className="truncate">{props.active?.name ?? t('organizations_heading')}</span>
            <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-72">
          <DropdownMenuLabel>{t('organizations_heading')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={props.active?.id ?? ''}
            onValueChange={async (id) => {
              if (id !== props.active?.id) {
                await request({ id });
              }
            }}
          >
            {props.organizations.map((item) => (
              <DropdownMenuRadioItem value={item.id} key={item.id}>
                <OrganizationMark small logo={item.logo} />
                <span className="truncate">{item.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={async () => {
              await request({ create: true });
            }}
          >
            <PlusIcon aria-hidden="true" />
            {t('create_heading')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {failed && <Alert variant="destructive">{t('generic_error')}</Alert>}
      <AlertDialog
        open={!!choice}
        onOpenChange={(open) => {
          if (!open) {
            setChoice(undefined);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t('discard_title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('discard_description')}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="outline">{t('cancel')}</Button>
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                onClick={async () => {
                  if (choice) {
                    await select(choice);
                  }
                }}
              >
                {t('continue')}
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
