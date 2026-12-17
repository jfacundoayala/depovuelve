import { Tabs } from "radix-ui";
import type { ComponentProps } from "react";

/** Pestañas de Radix: se manejan con las flechas y el lector de pantalla las anuncia. */
export const Pestanas = Tabs.Root;
export const Panel = (p: ComponentProps<typeof Tabs.Content>) => <Tabs.Content {...p} className={`pt-5 ${p.className ?? ""}`} />;
export const ListaPestanas = (p: ComponentProps<typeof Tabs.List>) => (
  <Tabs.List {...p} className="flex gap-6 border-b border-linea" />
);
export const Pestana = (p: ComponentProps<typeof Tabs.Trigger>) => (
  <Tabs.Trigger
    {...p}
    className="pestana -mb-px rounded-none border-b-[3px] border-transparent px-0 pt-0 pb-3 text-lg text-suave data-[state=active]:border-petroleo data-[state=active]:text-tinta"
  />
);
