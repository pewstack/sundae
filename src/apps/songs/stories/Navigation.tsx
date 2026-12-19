import { Button } from '@sundae/ui-web/components/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from '@sundae/ui-web/components/dropdown-menu';
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  SidebarInset,
} from '@sundae/ui-web/components/sidebar';
import {
  ArchiveIcon,
  CheckIcon,
  ChevronsUpDownIcon,
  FolderIcon,
  LibraryBigIcon,
  ListMusicIcon,
  MusicIcon,
  UsersIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Setlist } from './Model';
import type { LibraryId } from './Samples';

export type Destination = 'browse' | 'archive' | 'sets' | 'team' | 'order';
const areas = [
  ['browse', LibraryBigIcon],
  ['sets', ListMusicIcon],
  ['archive', ArchiveIcon],
  ['team', UsersIcon],
] as const;

export function Navigation(props: {
  id: LibraryId;
  sets: Setlist[];
  collections: string[];
  active: string;
  onSwitch: (id: LibraryId) => void;
  onNavigate: (target: Destination, value?: string) => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('SongsLibrary');
  return (
    <SidebarProvider className="min-h-0 flex-col gap-5 wrap-anywhere sm:gap-7 print:block">
      <header className="flex items-center justify-between gap-1 border-b border-border pb-4 print:hidden">
        <div className="flex shrink-0 items-center gap-2">
          <SidebarTrigger aria-label={t('menu')} className="md:hidden" />
          <MusicIcon className="size-9 rounded-md bg-accent p-2 text-primary max-[380px]:hidden" />
          <span className="text-heading-3 text-primary">{t('app')}</span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="min-w-0 px-2 text-end text-label"
              aria-label={`${t('switch_library')} · ${t(props.id)}`}
            >
              {t(props.id)}
              <ChevronsUpDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>{t('switch_library')}</DropdownMenuLabel>
            {(['personal', 'chapel', 'choir'] as const).map((id) => (
              <DropdownMenuItem
                key={id}
                onSelect={() => {
                  props.onSwitch(id);
                }}
              >
                {t(id)}
                {id === props.id && <CheckIcon className="ms-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div className="flex items-start gap-6 lg:gap-8 print:block">
        <Sidebar
          aria-label={t('menu')}
          closeLabel={t('close')}
          className="self-stretch md:w-44 md:bg-transparent lg:w-48"
        >
          <SidebarContent className="gap-7 md:ps-0 md:pe-4 md:pt-0">
            <SidebarMenu>
              {areas.map(([name, Icon]) =>
                name === 'team' && props.id === 'personal' ? null : (
                  <SidebarMenuItem key={name}>
                    <SidebarMenuButton
                      isActive={props.active === name}
                      tooltip={t(name)}
                      onClick={() => {
                        props.onNavigate(name);
                      }}
                    >
                      <Icon />
                      <span>{t(name)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ),
              )}
            </SidebarMenu>
            {props.collections.length > 0 && (
              <SidebarGroup>
                <SidebarGroupLabel>{t('collections')}</SidebarGroupLabel>
                <SidebarMenu>
                  {props.collections.map((collection) => (
                    <SidebarMenuItem key={collection}>
                      <SidebarMenuButton
                        isActive={props.active === collection}
                        tooltip={collection}
                        onClick={() => {
                          props.onNavigate('browse', collection);
                        }}
                      >
                        <FolderIcon />
                        <span>{collection}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            )}
            <SidebarGroup>
              <SidebarGroupLabel>{t('sets')}</SidebarGroupLabel>
              <SidebarMenu>
                {props.sets.map((set) => (
                  <SidebarMenuItem key={set.id}>
                    <SidebarMenuButton
                      isActive={props.active === set.id}
                      tooltip={set.name}
                      onClick={() => {
                        props.onNavigate('order', set.id);
                      }}
                    >
                      <ListMusicIcon />
                      <span>{set.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>{props.children}</SidebarInset>
      </div>
    </SidebarProvider>
  );
}
