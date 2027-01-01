import { BUTTON_ICON_CLASS, CardIcon } from "./card-icons";
import { ICON_BUTTON_CLASS } from "./icons";
import { COPY_MESSAGES, type CopyOutcome } from "./useLinkCopy";

interface CopyLinkButtonProps {
  /** How the last press went, while it is worth saying. */
  readonly outcome: CopyOutcome | null;
  readonly onCopy: () => void;
}

/** Copies a link to the card's spot: the installed app has no address bar to copy it from. */
export function CopyLinkButton({ outcome, onCopy }: CopyLinkButtonProps) {
  const label = outcome === "copied" ? COPY_MESSAGES.copied : "Copy link";
  return (
    <>
      {outcome === "failed" && (
        <span aria-hidden="true" className="absolute bottom-full right-0 mb-1 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-sm font-semibold text-bg">
          {COPY_MESSAGES.failed}
        </span>
      )}
      <button type="button" aria-label={label} title={label} onClick={onCopy} className={ICON_BUTTON_CLASS}>
        <CardIcon name={outcome === "copied" ? "check" : "link"} className={BUTTON_ICON_CLASS} />
      </button>
    </>
  );
}
