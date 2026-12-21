'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { SearchIcon } from 'lucide-react';
import { Input } from './input';

export function SearchField(props: {
  id?: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div data-slot="search-field" className={cn('relative min-w-0', props.className)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={props.id}
        type="search"
        className="ps-8"
        aria-label={props.label}
        placeholder={props.placeholder ?? props.label}
        value={props.value}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
    </div>
  );
}
