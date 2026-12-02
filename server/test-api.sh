#!/usr/bin/env bash
# =====================================================================
# Prueba de humo de la API
# =====================================================================
# Uso:
#   bash server/test-api.sh                # contra http://127.0.0.1:3000
#   BASE=https://mi-servicio.onrender.com bash server/test-api.sh
#
# Requiere: curl y python3 (para leer el JSON).
# No imprime claves ni tokens completos.
# =====================================================================
set -euo pipefail

BASE="${BASE:-http://127.0.0.1:3000}"
FALLOS=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

json() { python3 -c "import json,sys;d=json.load(open('$1'));print(eval(sys.argv[1],{'d':d,'all':all}))" "$2"; }

ok()   { printf '  \033[32mOK\033[0m   %s\n' "$1"; }
mal()  { printf '  \033[31mFALLA\033[0m %s\n' "$1"; FALLOS=$((FALLOS+1)); }

peticion() { # metodo ruta datos archivo [token]
    local metodo="$1" ruta="$2" datos="$3" archivo="$4" token="${5:-}"
    local args=(-sS -o "$archivo" -w '%{http_code}' -X "$metodo" "$BASE$ruta")
    [ -n "$datos" ] && args+=(-H 'content-type: application/json' -d "$datos")
    [ -n "$token" ] && args+=(-H "authorization: Bearer $token")
    local codigo
    codigo=$(curl "${args[@]}")
    printf '%s' "$codigo" > "$archivo.status"
}

comprobar() { # esperado archivo mensaje
    if [ "$(cat "$2.status")" = "$1" ]; then ok "$3"; else mal "$3 (HTTP $(cat "$2.status"))"; fi
}

echo "API: $BASE"

# --- Salud y cotización ----------------------------------------------
peticion GET /api/salud "" "$TMP/salud"
comprobar 200 "$TMP/salud" "GET /api/salud"

peticion POST /api/cotizar '{"tipo":"llavero","cantidad":12}' "$TMP/cot"
comprobar 200 "$TMP/cot" "cotizar docena de llaveros"
if [ "$(json "$TMP/cot" 'd["total"]')" = "26.4" ]; then ok "precio docena = 26.40"; else mal "precio docena"; fi

peticion POST /api/cotizar '{"tipo":"letrero_neon","ancho":50,"alto":25}' "$TMP/cot2"
comprobar 200 "$TMP/cot2" "cotizar letrero 50x25"

peticion POST /api/cotizar '{"tipo":"letrero_neon","ancho":1,"alto":1}' "$TMP/cot3"
comprobar 400 "$TMP/cot3" "rechaza letrero con medidas inválidas"

# --- Login ------------------------------------------------------------
peticion POST /api/auth/login '{"email":"cliente@kawa.local","clave":"cliente123"}' "$TMP/login"
comprobar 200 "$TMP/login" "login cliente"
TOKEN_CLIENTE=$(json "$TMP/login" 'd["token"]')

peticion POST /api/auth/login '{"email":"admin@kawa.local","clave":"malaclave"}' "$TMP/loginMal"
comprobar 401 "$TMP/loginMal" "rechaza clave mala"

peticion POST /api/auth/login '{"email":"admin@kawa.local","clave":"admin123"}' "$TMP/loginAdmin"
comprobar 200 "$TMP/loginAdmin" "login admin"
TOKEN_ADMIN=$(json "$TMP/loginAdmin" 'd["token"]')

peticion POST /api/auth/login '{"email":"operador@kawa.local","clave":"operador123"}' "$TMP/loginOp"
comprobar 200 "$TMP/loginOp" "login operador"
TOKEN_OP=$(json "$TMP/loginOp" 'd["token"]')

# --- Pedido de invitado ----------------------------------------------
peticion POST /api/ordenes '{"tipo":"reconocimiento_2d","detalle":"Prueba API","cantidad":1}' "$TMP/ordenInvitado"
comprobar 201 "$TMP/ordenInvitado" "invitado crea pedido"
ID_INVITADO=$(json "$TMP/ordenInvitado" 'd["orden"]["id"]')
TOKEN_GUEST=$(json "$TMP/ordenInvitado" 'd["orden"]["invitadoToken"]')

peticion GET "/api/ordenes/$ID_INVITADO?invitadoToken=$TOKEN_GUEST" "" "$TMP/verInvitado"
comprobar 200 "$TMP/verInvitado" "invitado ve su pedido"

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verAjeno"
comprobar 403 "$TMP/verAjeno" "sin token no ve el pedido"

peticion POST "/api/ordenes/$ID_INVITADO/mensajes" "{\"texto\":\"Hola\",\"invitadoToken\":\"$TOKEN_GUEST\"}" "$TMP/msgGuest"
comprobar 201 "$TMP/msgGuest" "invitado escribe en el chat"

peticion POST /api/ordenes/vincular "{\"invitadoToken\":\"$TOKEN_GUEST\"}" "$TMP/vincular" "$TOKEN_CLIENTE"
comprobar 200 "$TMP/vincular" "cliente vincula el pedido"
if [ "$(json "$TMP/vincular" 'd["vinculadas"]')" -ge 1 ]; then ok "vinculó al menos un pedido"; else mal "no vinculó nada"; fi

# --- Panel del taller -------------------------------------------------
peticion GET /api/ordenes "" "$TMP/ordenesOp" "$TOKEN_OP"
comprobar 200 "$TMP/ordenesOp" "operador lista todas las órdenes"

peticion GET /api/usuarios "" "$TMP/usuariosOp" "$TOKEN_OP"
comprobar 403 "$TMP/usuariosOp" "operador no lista usuarios"

peticion GET /api/usuarios "" "$TMP/usuariosAdmin" "$TOKEN_ADMIN"
comprobar 200 "$TMP/usuariosAdmin" "admin lista usuarios"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"En Cola"}' "$TMP/estado1" "$TOKEN_OP"
comprobar 200 "$TMP/estado1" "operador pone En Cola"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Enviado"}' "$TMP/estado2" "$TOKEN_OP"
comprobar 403 "$TMP/estado2" "operador no puede enviar"

peticion POST "/api/ordenes/$ID_INVITADO/mensajes" '{"texto":"Voy con tu pedido"}' "$TMP/msgOp" "$TOKEN_OP"
comprobar 201 "$TMP/msgOp" "operador responde en el chat"

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verFinal" "$TOKEN_CLIENTE"
comprobar 200 "$TMP/verFinal" "cliente ya ve el pedido vinculado"
if [ "$(json "$TMP/verFinal" 'len(d["orden"]["mensajes"])')" -ge 2 ]; then ok "chat conserva los dos mensajes"; else mal "chat incompleto"; fi

peticion GET /api/resumen "" "$TMP/resumen" "$TOKEN_ADMIN"
comprobar 200 "$TMP/resumen" "admin ve el resumen por estado"

peticion POST /api/auth/salir '' "$TMP/salir" "$TOKEN_CLIENTE"
comprobar 200 "$TMP/salir" "cerrar sesión"

peticion GET /api/yo '' "$TMP/yo" "$TOKEN_CLIENTE"
comprobar 401 "$TMP/yo" "token cerrado ya no sirve"

echo
if [ "$FALLOS" -eq 0 ]; then
    printf '\033[32mTodo pasó.\033[0m\n'
else
    printf '\033[31m%d prueba(s) fallaron.\033[0m\n' "$FALLOS"
    exit 1
fi
