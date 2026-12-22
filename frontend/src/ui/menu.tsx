import { DropdownMenu } from "radix-ui";
import type { ReactNode } from "react";

/** Menú de la barra, con Radix: se cierra con Escape y se recorre con las flechas. */
export function Menu({ boton, clase = "", apagado, children }: { boton: ReactNode; clase?: string; apagado?: boolean; children: ReactNode }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button className={clase} disabled={apagado}>{boton}</button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12} className="menu">
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function OpcionMenu({ titulo, nota, icono, alElegir }: { titulo: string; nota?: string; icono?: ReactNode; alElegir: () => void }) {
  return (
    <DropdownMenu.Item className="menu-opcion" onSelect={alElegir}>
      {icono}
      <span>
        <strong>{titulo}</strong>
        {nota && <small>{nota}</small>}
      </span>
    </DropdownMenu.Item>
  );
}
