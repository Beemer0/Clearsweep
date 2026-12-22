import type { ProfileEntry } from "@/lib/catalog";
import { PlatformSiblings } from "./PlatformSiblings";
import { SourceCitation } from "./SourceCitation";

const SOURCES_TITLE = "Identity sources (generation, years, powertrains)";

/**
 * What the profile covers and where that comes from: generation, powertrains, platform, review date
 * and sources. The sources fold away on their own, unless `listSources` says a parent already does that.
 */
export function ProfileFacts({ entry, listSources = false }: { readonly entry: ProfileEntry; readonly listSources?: boolean }) {
  const { profile } = entry;
  const sources = (
    <ul className="mt-2 space-y-1">
      {profile.identitySources.map((source, index) => <SourceCitation key={`${index}-${source.title}`} source={source} />)}
    </ul>
  );
  return (
    <>
      <dl className="grid gap-x-6 gap-y-2 text-ink sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-sm text-muted">Generation</dt><dd className="font-semibold">{profile.generation.label}</dd></div>
        <div><dt className="text-sm text-muted">Powertrains</dt><dd className="font-semibold">{profile.powertrains.join(", ")}</dd></div>
        <div><dt className="text-sm text-muted">Platform</dt><dd className="font-semibold">{entry.platformName ?? "None listed"}<PlatformSiblings siblings={entry.platformSiblings} /></dd></div>
        <div><dt className="text-sm text-muted">Last reviewed</dt><dd className="font-semibold">{profile.lastReviewed}</dd></div>
      </dl>
      {listSources ? (
        <div>
          <h3 className="font-semibold text-ink">{SOURCES_TITLE}</h3>
          {sources}
        </div>
      ) : (
        <details className="rounded-xl border border-glass-line glass p-3">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">{SOURCES_TITLE}</summary>
          {sources}
        </details>
      )}
    </>
  );
}
