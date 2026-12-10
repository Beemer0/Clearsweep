import type { Source } from "@/schemas/source";

const TYPE_LABELS: Readonly<Record<Source["type"], string>> = {
  oem_owners_manual: "OEM owner's manual",
  oem_service_manual: "OEM service manual",
  oem_body_repair_manual: "OEM body repair manual",
  oem_emergency_response_guide: "OEM emergency response guide",
  oem_press_material: "OEM press material",
  general_reference: "General reference",
  field_note: "Field note",
};

/**
 * A 44 px tall tap target on screen (FR-13 has no inline exemption). In print it goes back to an
 * inline link so the URL appended by `.print-url` wraps with the citation text.
 */
const LINK_CLASS = "print-url inline-flex min-h-11 items-center break-all text-accent underline print:inline print:min-h-0";

/** One citation line: type, title, publisher, reference, link and the date it was checked. */
export function SourceCitation({ source }: { readonly source: Source }) {
  return (
    <li className="text-sm text-muted">
      <span className="font-semibold text-ink">{TYPE_LABELS[source.type]}:</span> {source.title}
      {source.publisher !== undefined && <>, {source.publisher}</>}
      {source.reference !== undefined && <>. {source.reference}</>}
      {source.noteId !== undefined && <> (note {source.noteId})</>}
      {source.url !== undefined && (
        <>
          {" "}
          <a href={source.url} className={LINK_CLASS} rel="noopener noreferrer" target="_blank">
            Open source<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </>
      )}
      . Checked {source.accessedDate}.
    </li>
  );
}
