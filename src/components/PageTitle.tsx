interface PageTitleProps {
  readonly name: string;
  /** After the name, quieter: the model years, or what a guide covers. */
  readonly detail: string;
  readonly printedDetail?: string;
}

/** The title in a vehicle or guide page's bar. */
export function PageTitle({ name, detail, printedDetail }: PageTitleProps) {
  return (
    <h1 className="flex flex-wrap items-baseline gap-x-3 text-[1.375rem] font-bold leading-tight tracking-tight sm:text-[1.75rem] xl:text-[2rem]">
      {name}{" "}
      <span className="text-[0.9375rem] font-normal tracking-normal whitespace-nowrap text-muted sm:text-[1.0625rem]">
        <span className={printedDetail === undefined ? undefined : "print:hidden"}>{detail}</span>
        {printedDetail !== undefined && <span className="hidden print:inline">{printedDetail}</span>}
      </span>
    </h1>
  );
}
