import { GrimoireSeal } from "@/client/features/library/grimoire-seal.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Library/Grimoire Seal",
  component: GrimoireSeal,
  tags: ["autodocs"],
  args: { quest: { name: "Garden", life: false } },
});

export const Grimoire = meta.story({ args: {} });

export const Life = meta.story({
  args: { quest: { name: "Life", life: true } },
});

export const Resting = meta.story({ args: { resting: true } });
