# OCR de los diagramas — Módulo II

Texto extraído con Tesseract (spa, psm 11) de las 14 imágenes embebidas en `Arquitectura de Software Modulo  II.pdf` (páginas 6-13). Es un auxiliar, **no reemplaza al PDF**: el OCR desordena bloques y puede confundir números.


## p6 — Diagrama General de Casos de Uso

```text
API Externa lA

Usuarios del Sistema

Sistenrá Web KawaProyects3D

$1: Demanda y Cotización

----Consulta Externa

Usuario Invitado

Solicitar Presupuesto

Cliente Registrado

Consultar Avance Orden

Aprobar Cotización / Pago

52: Producción e Inventario

Asignar a Impresora

Dispara.

Descontar y Consultar Inventario

-=="Dispara Cálculo

$3: Logística

Gestionar Despacho

e

Liquidar Rentabilidad
```

## p7.1 — Caso de Uso: Cliente / Invitado

```text
Portal Comercial KawaProyects3D

Ingresar parámetros y generar lA 3D ]

RA

| Usuario Invitado

j

Solicitar Presupuesto ]

Ns

| Cliente Registrado ]

Aceptar Cotización y Pagar Anticipo

_

Consultar Avance de Orden
```

## p7.2 — Caso de Uso: Administrador (Maker)

```text
Panel Administrativo

Verificar y Aprobar Ordenes

Asignar Orden a Impresora Libre |

Administrador Kawa

Supervisar Alertas de Inventario ]

¡ Coordinar Despacho a Cliente |

Consultar Rentabilidad Final
```

## p7.3 — Caso de Uso: Operador de Taller

```text
Módulo de Producción e Inventario

Cambiar estado Máquina a Ocupada |

Reportar Falla (Correctivo) |

Operador de Taller

Marcar Impresión Terminada |

Verificar Descuento de Material |

Ingresar Gastos Manuales pe

“Actualiza ””
```

## p8 — Diagrama de Actividades (ciclo completo)

```text
Cliente cotiza con

-

(Pago 508)

ES

5]

aller Producción

raro

pS

(enregarisca)

pe
```

## p9 — Diagrama de Clases

```text
PagoRecibido

«+int id_pago

+string metodo_pago

ao

Recibe

+float monto

+string moneda

«+string referencia

+verificarAprobacion()

Impresora3D

+int id_impresora

Ejecutada en-

+string modelo

Cliente

OrdenTrabajo

+string estado_actual

A

«+int id_cliente

+int id_orden

1

+asignarTrabajo()

«+string nombre

o.

+string parametros_ia

+string telefono

—Genera—

+string estado

1

InventarioMaterial

«+string direccion

+float precio_total_usd

GastoProduccion

+bool es_invitado

+date fecha_creacion

+int id_material

P

+int id_gasto

+string tipo

+solicitarCotizacion() |

+cambiarEstado()

1

+float gramos_filamento

ad

«+string color

Genera:

Reduce-—|

+float metros_neon

+float cantidad_actual

+float costo_total_usd

+string unidad_medida

+float stock_minimo

+descontarDelnventario()

+alertarStock()

Despacho

+int

]_ despacho

1

+string metodo_envio

Deriva en ——

+string estado_logistica

+date fecha_entrega

P

+cerrarEntrega()
```

## p10 — Diagrama de Secuencias

```text
Impresora3D

1

+string modelo

Ejecutada en:

+string estado

+asignarTrabajo()

OrdenTrabajo

Cliente

GastosProd

Inventario

|

+int id

1

1.2

+string tipo_material

+int id

|

0.-*| +string estado

+float g filamento

Genera

Reduce:

+float cantidad_actual

+string nombre

a mar +float cobrado

+float mt_neon

+float stock_minimo

+float costo_prod

+solicitarCotizacion() |

+descontarDelnventario()

+calcularMargen()

+alertarStock()

Despacho

+string via

Deriva en”—————

+string estado

+cerrarEntrega()
```

## p11.1 — Diagrama de Estados: Impresora 3D

```text
Pago de Anti

rito) adi tc co tn id] rai po) ep cia 0

Cliente no avanza

5

a
```

## p11.2 — Diagrama de Estados: Orden de Trabajo

```text
Inicia impresión de piez

za

A Ocupada |-———Detecta falla (Correctivo)

(O—Encender y Cati

Libre

Finatiza impresión exitosa

'eparación concluid
```

## p12 — Diagrama de Despliegue (con API externa)

```text
Backend BaaS

Nodo Cliente

JSON————>> PostgREST

PostgreSQL BD

Terceros

App KawaProyects

Alojamiento

HTTPS————>>> GitHub Pages
```

## p12 — Diagrama de Componentes

```text
Terceros

API Modelado 3D

ES

Frontend Cliente el

mn. -ol

Petición”

Generador (IA)

Backend Supabase

Gestión Taller/Stock -————————>> Cliente Supabase -—+——CRUD———»* Endpoint REST +——)>' Accesos RLS +——B> PostgreSQL

Despachos
```

## p13 — Diagrama de Entidad-Relación

```text
PES

0%

pa

mauinas 34 despachos

mauinas Je gastos_produccion

Q id_despacho : int(11)

q id_gasto : int(11)

48 id_orden : int(11)

44 1d_orden : int(14)

(E) metodo_envio : varchar(50)

ts gramos_fiamento : decimal(8,2)

Q estado logistica : enum(Pendiente"'En Ruta". Entregado)

$ metros_neon - decimal(8.2)

y costo_total_usd : decimal(10,2)

[a fecha_entrega : timestamp

EJ TUTET XI

9 id_orden : int(11)

48 1d_cliente : int(11)

|

maquinas 3d pagos_recibidos

Q id_pago : int(11)

o estado - enum(Presupuestada' Aprobada" En Produccion', Terminada'En Despacho", Liquidada') |

44 id_orden <int(11)

A metodo_pago : varchar(50)

4 monto: decimal(10.2)

(A moneda : varchar(10)

(a referencia : varchar(100)

oline]

s

>

/

EJE

«3 inventario_materiales

mguir

impresoras_3d

0 id impresora - int(11)

(A modelo : varchar(50)

9 estado_actual : enum(Libre"Ocupada'En Falla")

18 es_invitado - tinyint(1)

y Stock_minimo : decimal(10,2)
```

## Apéndice — OCR alternativo del diagrama ER (psm 4, mejor orden de columnas)

```text
La
(3
d mquinas 34 despachos maquinas 34 gastos_produccion
a Q id_despacho : int(11) 0 id_gasto : int(11)
Lo m4 id_ orden: int(11) o 1 idorden : int(t1)
B (8) metodo_envio : varchar(50) 4 gramos_filamento : decimal(8,2)
se 4 estado logistica : enum(Pendiente"En Ruta''Entregado) $ metros_neon - decimal(8.2)
O] [ntermesa: mesano Mo] Tr 2] asno a: cnat102)
e 9 id_orden : int(11) -
e 4 d_cliente - int(11) |
e 1 10_impresora : int(11) o, mauinas 3 pagos_recibidos
e (1D) parametros_ia : text Q id_pago - int(11)
4 estado : enum(Presupuestada''Aprobada' En Produccion' Terminada'En Despacho" 'Liquidada”) | 48 id_orden - int(11)
o 44 precio_total_usd : decimal(10.2) () metodo_pago : varchar(50)
o A Y 48 monto : decimal(10.2)
e (3 moneda : varchar(10)
a (p referencia : varchar(100)
(9)
L le! mawinas 2: contes] a+] mavinas 2: inventario_ materiales

Q id_cliente : int(11)
£ nombre : varchar(100)

|

0 id impresora - int(11)
(A modelo : varchar(50)
9 estado_actual : enum(Libre"Ocupada'En Falla")

1 0 acosa

y stock_minimo : decimal(10.2)

```
