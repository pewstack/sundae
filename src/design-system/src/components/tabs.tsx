'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Slot, Tabs as TabsPrimitive } from 'radix-ui';

export function Tabs(props: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      {...props}
      data-slot="tabs"
      className={cn(
        'flex gap-3 text-body-sm data-[orientation=horizontal]:flex-col',
        props.className,
      )}
    />
  );
}

function moveWave(previous: HTMLElement, next: HTMLElement) {
  // Read the moving wave before stopping it so a quick reversal starts where it left off.
  const from = previous.getBoundingClientRect();
  const to = next.getBoundingClientRect();
  const left = from.left - to.left;
  const right = to.right - from.right;
  // On an early reversal one edge is still at its destination. Pull the other one back first.
  const leftLeads = right === 0 || (left !== 0 && left > right);
  const style = getComputedStyle(previous);
  const wavelength = Number(style.getPropertyValue('--wavelength').replace('px', ''));
  const phase = Number(style.getPropertyValue('--tab-wave-phase').replace('px', ''));
  delete previous.dataset.moving;
  if (!from.width || !to.width || !wavelength) {
    return;
  }

  // Let one crest travel with the crawl. Reveal the remaining distance as the line extends.
  const distance = (right - left) / 2;
  const roll = Math.sign(distance) * Math.min(Math.abs(distance), wavelength);
  const cycles = Math.round((distance - roll - phase) / wavelength);
  next.style.setProperty('--wave-phase', `${phase + cycles * wavelength}px`);
  next.style.setProperty('--wave-front', `${leftLeads ? left : right}px`);
  next.style.setProperty('--wave-tail', `${leftLeads ? right : left}px`);
  next.style.setProperty('--wave-y', `${from.top - to.top}px`);
  next.dataset.moving = leftLeads ? 'left' : 'right';

  // Avoid replaying an old switch when a hidden list reappears or motion is re-enabled.
  const [motion] = next.getAnimations();
  if (motion) {
    motion.onfinish = () => {
      delete next.dataset.moving;
    };
  } else {
    delete next.dataset.moving;
  }
}

function observeSelection(list: HTMLElement) {
  const selectedWave = () =>
    list.querySelector<HTMLElement>('[aria-selected="true"] > [data-slot="tabs-wave"]');
  let current = selectedWave();
  const observer = new MutationObserver(() => {
    const next = selectedWave();
    if (current && next && current !== next) {
      moveWave(current, next);
    }
    current = next;
  });
  observer.observe(list, { subtree: true, childList: true, attributeFilter: ['aria-selected'] });
  return () => {
    observer.disconnect();
  };
}

export function TabsList(props: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <Slot.Root ref={observeSelection}>
      <TabsPrimitive.List
        {...props}
        data-slot="tabs-list"
        className={cn('view-tabs w-fit data-[orientation=vertical]:flex-col', props.className)}
      />
    </Slot.Root>
  );
}

export function TabsTrigger(props: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      {...props}
      data-slot="tabs-trigger"
      className={cn(
        'view-tab cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
        props.className,
      )}
    >
      <Slot.Slottable>{props.children}</Slot.Slottable>
      <span aria-hidden="true" data-slot="tabs-wave" />
    </TabsPrimitive.Trigger>
  );
}

export function TabsContent(props: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      {...props}
      data-slot="tabs-content"
      className={cn('min-w-0 flex-1', props.className)}
    />
  );
}
