import type { ReactNode } from 'react';

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <section className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
      <div className="flex flex-col gap-2">
        {eyebrow ? <p className="text-xs sm:text-sm font-medium text-accent">{eyebrow}</p> : null}
        <h1 className="text-xl sm:text-2xl font-semibold tracking-normal text-ink">{title}</h1>
        {description ? <p className="max-w-3xl text-xs sm:text-sm leading-6 text-ink/70">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-0">{actions}</div> : null}
    </section>
  );
}
