import type { JSX } from "react";
import { HomePins } from "@/client/features/home/home-pins.tsx";
import type { HomePin, HomeSection } from "@/shared/domain/home/home-pins.ts";
import type { HomeSectionView } from "@/shared/presentation/home/home-section-view.ts";

function homePinsFixture({
  pins,
  SECTIONS,
}: {
  readonly pins: readonly HomePin[];
  readonly SECTIONS: Readonly<Record<HomeSection, HomeSectionView>>;
}): JSX.Element {
  return <HomePins savedPins={pins} sections={SECTIONS} />;
}

function homePins2Fixture({ id }: { readonly id: HomeSection }): JSX.Element {
  return <p>{`${id} body`}</p>;
}

export { homePins2Fixture, homePinsFixture };
