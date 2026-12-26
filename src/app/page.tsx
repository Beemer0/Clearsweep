import { CarSymbols } from "@/components/CarDrawing";
import { HomeFinder } from "@/components/HomeFinder";
import { browseData, getCatalog } from "@/lib/catalog";

export default function HomePage() {
  const catalog = getCatalog();
  return (
    <main className="mx-auto max-w-[77.5rem] px-3.5 pb-10 sm:px-5">
      <CarSymbols />
      <HomeFinder dataset={catalog.search} data={browseData(catalog)} />
    </main>
  );
}
