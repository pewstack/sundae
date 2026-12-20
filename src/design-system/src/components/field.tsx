'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { CircleAlertIcon } from 'lucide-react';
import { cloneElement, useId } from 'react';
import { Label } from './label';

export function Field(props: {
  id?: string;
  className?: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: string;
  'aria-describedby'?: string;
  children: React.ReactElement<
    Pick<React.HTMLAttributes<HTMLElement>, 'id' | 'aria-invalid' | 'aria-describedby'>
  >;
}) {
  const generatedId = useId();
  const id = props.children.props.id ?? props.id ?? generatedId;
  const descriptionId = props.description ? `${id}-description` : undefined;
  const errorId = props.error ? `${id}-error` : undefined;
  const describedBy = [
    props.children.props['aria-describedby'],
    props['aria-describedby'],
    descriptionId,
    errorId,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div data-slot="field" className={cn('grid min-w-0 gap-1', props.className)}>
      <Label htmlFor={id}>{props.label}</Label>
      {/* oxlint-disable-next-line react/no-clone-element -- Slot lets a child's aria-invalid override a visible field error. */}
      {cloneElement(props.children, {
        id,
        'aria-invalid': props.error ? true : (props.children.props['aria-invalid'] ?? false),
        'aria-describedby': describedBy || undefined,
      })}
      {props.description && (
        <span
          id={descriptionId}
          data-slot="field-description"
          className="text-caption text-muted-foreground"
        >
          {props.description}
        </span>
      )}
      {props.error && (
        <span
          id={errorId}
          data-slot="field-error"
          className="flex items-start gap-1.5 text-caption text-destructive"
        >
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {props.error}
        </span>
      )}
    </div>
  );
}
