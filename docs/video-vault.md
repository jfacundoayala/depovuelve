# Guion del video (60 segundos)

Se graba entero en la web, con la cuenta admin del vault conectada en la billetera: esa cuenta invierte y también corre `accrue`.

| Tiempo | Qué se ve | Qué decir |
| :-- | :-- | :-- |
| 0:00 | La web abierta, con la cuenta conectada | "Este es mi vault en Stellar Testnet. Invertís USDC y recibís shares." |
| 0:08 | Escribir 100 y tocar **Invertir 100 USDC** | "Invierto 100. Mi contrato inversor los deposita en el vault y recibo 100 shares, a 1,00 cada una." |
| 0:24 | La posición en 100, el precio en 1,0000 y el edificio a oscuras | "Esta es mi posición, y este el precio por share." |
| 0:30 | Pestaña **Accrue**, 5, y tocar **Correr accrue** | "Ahora corro accrue de 5 %. Solo el admin puede, y pone el interés en el acto." |
| 0:42 | Se enciende el primer piso: 105 y 1,0500 | "El precio subió a 1,05 y mi posición vale 105. El APY es una estimación: supone un accrue por mes." |
| 0:52 | Más abajo, el gráfico, los movimientos y los links a Stellar Expert | "Los dos contratos están en Testnet y el código está en el repo." |

## Antes de grabar

El vault tiene que estar vacío: cuando todos retiran, el precio vuelve a 1,00.

```bash
bash scripts/vault.sh retirar    # retira lo que dejó la prueba
bash scripts/vault.sh ver        # tiene que decir accrues 0 y shares 0
```

La cuenta admin es `gu-desplegador`, del CLI de Stellar. Para usarla en la web hay que importarla en la billetera, en Testnet. La clave no se muestra en el video ni se sube al repo.

## Si la billetera falla

Con «Probar sin billetera» se invierte igual. El `accrue` se corre en una terminal, en la raíz del repo, y la web se actualiza sola en unos segundos:

```bash
bash scripts/vault.sh accrue 5
```
