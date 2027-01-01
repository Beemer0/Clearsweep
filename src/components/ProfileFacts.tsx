import type { ProfileEntry } from "@/lib/catalog";
import { ProfileLinks } from "./ProfileLinks";
import { SourceCitation } from "./SourceCitation";

/**
 * What the profile covers and where that comes from: generation, powertrains, platform, review date
 * and sources. The page keeps it folded under "About this page".
 */
export function ProfileFacts({ entry }: { readonly entry: ProfileEntry }) {
  const { profile } = entry;
  const otherGenerations = entry.otherGenerations.map(({ id, years }) => ({ id, text: `${entry.makeName} ${entry.modelName} ${years}` }));
  const platformSiblings = entry.platformSiblings.map(({ id, name, years }) => ({ id, text: `${name} ${years}` }));
  return (
    <>
      <dl className="grid gap-x-6 gap-y-2 text-ink sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-sm text-muted">Generation</dt><dd className="font-semibold">{profile.generation.label}<ProfileLinks label="Other generations" links={otherGenerations} /></dd></div>
        <div><dt className="text-sm text-muted">Powertrains</dt><dd className="font-semibold">{profile.powertrains.join(", ")}</dd></div>
        <div><dt className="text-sm text-muted">Platform</dt><dd className="font-semibold">{entry.platformName ?? "None listed"}<ProfileLinks label="Also on this platform" links={platformSiblings} /></dd></div>
        <div><dt className="text-sm text-muted">Last reviewed</dt><dd className="font-semibold">{profile.lastReviewed}</dd></div>
      </dl>
      <div>
        <h3 className="font-semibold text-ink">Identity sources (generation, years, powertrains)</h3>
        <ul className="mt-2 space-y-1">
          {profile.identitySources.map((source, index) => <SourceCitation key={`${index}-${source.title}`} source={source} />)}
        </ul>
      </div>
    </>
  );
}
