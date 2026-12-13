export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-bg/90 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+1rem)] backdrop-blur md:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
    </header>
  );
}
