import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@sundae/design-system/components/alert-dialog';
import { Button } from '@sundae/design-system/components/button';
import { Card, CardDescription, CardTitle } from '@sundae/design-system/components/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/design-system/components/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@sundae/design-system/components/tooltip';
import { CircleHelpIcon, PencilIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

export function EditService() {
  const t = useTranslations('Stories');
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(t('service'));

  return (
    <Card>
      <CardTitle>{t('dialogs')}</CardTitle>
      <CardDescription className="wrap-anywhere">{title}</CardDescription>
      <div className="flex flex-wrap gap-2">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <PencilIcon aria-hidden="true" />
              {t('edit')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('edit')}</DialogTitle>
              <DialogDescription>{t('preview_only')}</DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const name = data.get('title');
                if (typeof name === 'string') {
                  setTitle(name.trim());
                }
                setOpen(false);
              }}
            >
              <Field label={t('title')}>
                <Input name="title" defaultValue={title} required pattern=".*\S.*" />
              </Field>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{t('cancel')}</Button>
                </DialogClose>
                <Button type="submit">{t('save')}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline">{t('reset')}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('reset_title')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('reset_hint', { name: t('service') })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel asChild>
                <Button variant="outline">{t('cancel')}</Button>
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setTitle(t('service'));
                  }}
                >
                  {t('reset')}
                </Button>
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Card>
  );
}

export function ContextHelp() {
  const t = useTranslations('Stories');

  return (
    <Card>
      <CardTitle>{t('context')}</CardTitle>
      <CardDescription>{t('context_hint')}</CardDescription>
      <TooltipProvider>
        <Popover>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button size="icon" variant="secondary" aria-label={t('details')}>
                  <CircleHelpIcon aria-hidden="true" />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>{t('details')}</TooltipContent>
          </Tooltip>
          <PopoverContent aria-label={t('details')}>
            <strong className="text-label">{t('details')}</strong>
            {t('preview_only')}
            <PopoverClose asChild>
              <Button variant="outline">{t('close')}</Button>
            </PopoverClose>
          </PopoverContent>
        </Popover>
      </TooltipProvider>
    </Card>
  );
}
