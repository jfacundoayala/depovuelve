import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Punto = { mes: number; precio: number };
const num = (n: number, d: number) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });

/** El precio por share, un escalón por cada `accrue`. */
export default function GraficoPrecio({ puntos }: { puntos: Punto[] }) {
  const ultimo = puntos[puntos.length - 1];
  const hasta = Math.max(12, Math.ceil(ultimo.mes / 12) * 12);
  // Un tramo más para que el último escalón se vea plano hasta hoy.
  const datos = [...puntos, { mes: Math.min(hasta, ultimo.mes + 0.5), precio: ultimo.precio }];
  const min = Math.min(...puntos.map((p) => p.precio));
  // Marcas redondas: 1,00, 1,05, 1,10…
  const paso = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((s) => (ultimo.precio - min) / s <= 4) ?? (ultimo.precio - min) / 4;
  const desde = Math.floor(min / paso + 1e-9);
  const marcas = Array.from({ length: Math.floor(ultimo.precio / paso) - desde + 2 }, (_, i) => (desde + i) * paso);
  return (
    <ResponsiveContainer width="100%" height={300}>
      <AreaChart data={datos} margin={{ top: 16, right: 6, bottom: 0, left: 0 }} accessibilityLayer>
        <CartesianGrid vertical={false} stroke="var(--color-linea)" />
        <XAxis
          dataKey="mes" type="number" domain={[0, hasta]} ticks={[0, 3, 6, 9, 12].map((m) => (m * hasta) / 12)}
          tickFormatter={(m: number) => (m === 0 ? "inicio" : `mes ${m}`)} tickLine={false} axisLine={false}
          tick={{ fill: "var(--color-suave)", fontSize: 14 }} tickMargin={10} padding={{ left: 22, right: 22 }} interval={0}
        />
        <YAxis
          orientation="right" domain={[marcas[0], marcas[marcas.length - 1]]} ticks={marcas} width={52} tickLine={false} axisLine={false}
          tickFormatter={(v: number) => num(v, 2)} tick={{ fill: "var(--color-suave)", fontSize: 14 }}
        />
        <Tooltip
          cursor={{ stroke: "var(--color-petroleo)", strokeDasharray: "3 4" }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as Punto | undefined) : undefined;
            if (!p) return null;
            const m = Math.floor(p.mes);
            return (
              <div className="rounded-lg bg-noche px-3 py-2 text-white">
                {m === 0 ? "Inicio" : `Mes ${m}`}: <strong>{num(p.precio, 4)}</strong>
              </div>
            );
          }}
        />
        <Area type="stepAfter" dataKey="precio" stroke="var(--color-petroleo)" strokeWidth={3} fill="var(--color-petroleo)" fillOpacity={0.09} dot={false} activeDot={false} isAnimationActive={false} />
        <ReferenceDot x={datos[datos.length - 1].mes} y={ultimo.precio} r={6} fill="var(--color-petroleo)" stroke="#fff" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
