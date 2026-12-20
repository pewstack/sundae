export function SettingsPage(props: { children: React.ReactNode }) {
  return (
    <div className="@container grid grid-cols-1 content-start gap-3 py-4 text-body-sm wrap-anywhere">
      {props.children}
    </div>
  );
}

export function SettingsHeading(props: { title: string; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="min-w-0 text-heading-1 text-heading">{props.title}</h1>
      {props.actions}
    </header>
  );
}
