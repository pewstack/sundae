# Working on the design system

Sundae’s First Light components live in `src/design-system`. The library supplies React controls, interaction behavior and Tailwind tokens. Apps own their data, validation and translated copy.

## Develop with Storybook

Start the [local development workflow](/local-setup) with `mise run dev` and open `http://localhost:6006`. For component work without Next.js, PGlite or Spotlight, run `mise run dev:storybook`. Examples use local data and never save to the app.

[Open the published design system](https://pewstack.github.io/sundae/design-system/) to browse components, patterns and conceptual templates without installing the project.

The [Fictional filter](https://pewstack.github.io/sundae/design-system/?tags=fictional) collects proposed screens and workflows. Add `tags: ['fictional']` to the page’s `preview.meta` to label its sidebar entry, documentation and stories. [Review the cleanup steps](https://pewstack.github.io/sundae/design-system/?path=/docs/guidelines-contributing--docs) when a design ships or is retired.

## Write a story

Add a `*.stories.tsx` file in `src/design-system/stories`. Import the shared preview so the story gets the same theme, font, translations and accessibility checks as the rest of the library. Give each meaningful state a named export.

```tsx
import preview from '@sundae/storybook/preview';
import { Switch } from '@sundae/design-system/components/switch';
import { Label } from '@sundae/design-system/components/label';
import { useTranslations } from 'next-intl';

function CalendarSetting(props: React.ComponentProps<typeof Switch>) {
  const t = useTranslations('Stories');
  return <Label><Switch {...props} />{t('public')}</Label>;
}

const meta = preview.meta({
  title: 'Components/Forms/Switch',
  component: Switch,
  render: CalendarSetting,
  args: { disabled: false },
});

export const Off = meta.story({});
export const On = meta.story({ args: { defaultChecked: true } });
export const Disabled = meta.story({ args: { disabled: true } });
```

When a story uses a helper from another file, write the JSX in the story, for example `render: (props) => <VenueField {...props} />`. Storybook needs that JSX to generate a snippet for an imported helper. Keep the public component in `component` when the page documents a single control.

Add example copy to both files in `stories/locales`. Keep data fetching and app-specific messages out of the story. For interactive behavior, add a `play` function like the keyboard example in `Tabs.stories.tsx`.

| Task | Command |
| --- | --- |
| Run stories in Chromium, including interactions and accessibility checks | `mise run test -- --project storybook` |
| Run all unit, browser and story tests | `mise run test` |
| Build a standalone copy in `storybook-static/` | `mise run storybook:build` |

CI runs the stories with the existing Vitest suite and builds the standalone catalogue separately from Next.js. The Storybook config uses TypeScript 6 for prop extraction while the workspace compiler stays on TypeScript 7.

## Import a component

Add `"@sundae/design-system": "workspace:*"` to the consuming workspace’s dependencies. The web shell already loads `@sundae/design-system/theme.css`, registers the workspace sources with Tailwind and supplies Outfit.

Import named exports from `@sundae/design-system/components/<module>`. Related parts share one module. For example, `Dialog`, `DialogTitle` and `DialogClose` all come from `dialog`.

See [Getting started in Storybook](https://pewstack.github.io/sundae/design-system/?path=/docs/introduction-getting-started--docs) for a form example and [the foundations](https://pewstack.github.io/sundae/design-system/?path=/docs/foundations-first-light--docs) for semantic roles and layout guidance.

## Review visual changes

A story with `tags: ['visual']` gets a Chromium screenshot comparison after its interactions. The Linux baselines live under `src/design-system/stories/__screenshots__`. The planner covers desktop and 320px French Stage layouts. The dashboard covers loading, empty search and error states. The Stage chart protects chord and lyric alignment.

Run `mise run test -- --project storybook` to compare. For an intentional change on Linux, update only the affected file, for example `mise run test -- --project storybook Templates.stories --update`. Inspect the PNG changes and commit the reviewed baselines with the story. Other operating systems render text differently, so CI uses Linux Chromium as the reference.

## Extend the library

1. Put shared controls in `src/design-system/src/components/<module>.tsx`. Keep app-specific compositions in the app. The package exports component subpaths automatically.
2. Follow the existing named exports, `data-slot` attributes and `cn` helper. Pass consumer classes last. Add a client boundary when the component uses browser behavior or hooks.
3. Add stories for the component and its important states. Explain the design decision in the story’s Docs page. Use standalone MDX in the same directory for longer guides.
4. Add a co-located browser test for keyboard behavior, form submission or focus management. Run `mise run test`, `mise run test:e2e`, `mise run lint`, `mise run check:types`, `mise run check:deps` and `mise run check:i18n`.
5. Check the narrowest layout at 320px, long French labels, keyboard focus, 200% zoom, reduced motion and both surfaces.
