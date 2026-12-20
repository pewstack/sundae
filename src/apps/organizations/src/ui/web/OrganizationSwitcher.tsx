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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@sundae/design-system/components/dialog';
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
import { ChevronsUpDownIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { OrganizationActions, OrganizationSummary } from '../../contracts';
import { OrganizationMark } from './OrganizationLogo';

type Choice = { create: true } | { id: string };

export function OrganizationSwitcher(props: {
  organizations: OrganizationSummary[];
  active?: OrganizationSummary;
  dirty: boolean;
  disabled: boolean;
  setActive: OrganizationActions['setActive'];
  children: React.ReactNode;
}) {
  const t = useTranslations('Organization');
  const [creating, setCreating] = useState(false);
  const [choice, setChoice] = useState<Choice>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function select(next: Choice) {
    setFailed(false);
    if ('create' in next) {
      setCreating(true);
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
    if (props.dirty) {
      setChoice(next);
      return;
    }
    await select(next);
  }

  return (
    <div className="grid max-w-full min-w-0 grid-cols-1 gap-2">
      {props.organizations.length === 1 && props.active ? (
        <Button
          variant="outline"
          disabled={props.disabled}
          onClick={async () => {
            await request({ create: true });
          }}
        >
          <PlusIcon aria-hidden="true" />
          {t('create_heading')}
        </Button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="max-w-full min-w-0 sm:max-w-72"
              disabled={props.disabled}
              loading={pending}
              aria-label={t('switch_organization', {
                name: props.active?.name ?? t('organizations_heading'),
              })}
            >
              <OrganizationMark small logo={props.active?.logo} />
              <span className="truncate">{props.active?.name ?? t('organizations_heading')}</span>
              <ChevronsUpDownIcon aria-hidden="true" className="text-muted-foreground" />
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
      )}
      {failed && <Alert variant="destructive">{t('generic_error')}</Alert>}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('create_heading')}</DialogTitle>
            <DialogDescription>{t('create_description')}</DialogDescription>
          </DialogHeader>
          {props.children}
        </DialogContent>
      </Dialog>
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
