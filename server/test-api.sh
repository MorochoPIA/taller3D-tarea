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

ok()  { printf '  \033[32mOK\033[0m   %s\n' "$1"; }
mal() { printf '  \033[31mFALLA\033[0m %s\n' "$1"; FALLOS=$((FALLOS+1)); }

peticion() { # metodo ruta datos archivo [token] [cabecera-extra]
    local metodo="$1" ruta="$2" datos="$3" archivo="$4" token="${5:-}" extra="${6:-}"
    local args=(-sS -o "$archivo" -w '%{http_code}' -X "$metodo" "$BASE$ruta")
    if [ -n "$datos" ]; then args+=(-H 'content-type: application/json' -d "$datos"); fi
    if [ -n "$token" ]; then args+=(-H "authorization: Bearer $token"); fi
    if [ -n "$extra" ]; then args+=(-H "$extra"); fi
    local codigo
    codigo=$(curl "${args[@]}")
    printf '%s' "$codigo" > "$archivo.status"
}

comprobar() { # esperado archivo mensaje
    if [ "$(cat "$2.status")" = "$1" ]; then ok "$3"; else mal "$3 (HTTP $(cat "$2.status"))"; fi
}

echo "API: $BASE"

# --- Salud, cabeceras y cotización -----------------------------------
peticion GET /api/salud "" "$TMP/salud"
comprobar 200 "$TMP/salud" "GET /api/salud"

if curl -sSI "$BASE/api/salud" | grep -qi '^x-content-type-options: nosniff'; then
    ok "cabecera X-Content-Type-Options"
else
    mal "falta X-Content-Type-Options"
fi

if curl -sSI "$BASE/api/salud" | grep -qi '^cache-control: no-store'; then
    ok "la API no se cachea"
else
    mal "la API se está cacheando"
fi

peticion POST /api/cotizar '{"tipo":"llavero","cantidad":12}' "$TMP/cot"
comprobar 200 "$TMP/cot" "cotizar docena de llaveros"
if [ "$(json "$TMP/cot" 'd["total"]')" = "26.4" ]; then ok "precio docena = 26.40"; else mal "precio docena"; fi

peticion POST /api/cotizar '{"tipo":"letrero_neon","ancho":50,"alto":25}' "$TMP/cot2"
comprobar 200 "$TMP/cot2" "cotizar letrero 50x25"

peticion POST /api/cotizar '{"tipo":"letrero_neon","ancho":1,"alto":1}' "$TMP/cot3"
comprobar 400 "$TMP/cot3" "rechaza letrero con medidas inválidas"

peticion POST /api/cotizar '{"tipo":"letrero_neon","ancho":500,"alto":500,"cantidad":1000}' "$TMP/cot4"
comprobar 400 "$TMP/cot4" "rechaza pedido que supera el máximo"

# --- Login ------------------------------------------------------------
peticion POST /api/auth/login '{"email":"cliente@kawa.local","clave":"cliente123"}' "$TMP/login"
comprobar 200 "$TMP/login" "login cliente"
TOKEN_CLIENTE=$(json "$TMP/login" 'd["token"]')

peticion POST /api/auth/login '{"email":"admin@kawa.local","clave":"malaclave"}' "$TMP/loginMal"
comprobar 401 "$TMP/loginMal" "rechaza clave mala"

peticion POST /api/auth/login '{"email":"nadie@kawa.local","clave":"cualquiercosa"}' "$TMP/loginNo"
comprobar 401 "$TMP/loginNo" "rechaza correo inexistente con el mismo mensaje"

peticion POST /api/auth/login '{"email":"admin@kawa.local","clave":"admin123"}' "$TMP/loginAdmin"
comprobar 200 "$TMP/loginAdmin" "login admin"
TOKEN_ADMIN=$(json "$TMP/loginAdmin" 'd["token"]')

peticion POST /api/auth/login '{"email":"operador@kawa.local","clave":"operador123"}' "$TMP/loginOp"
comprobar 200 "$TMP/loginOp" "login operador"
TOKEN_OP=$(json "$TMP/loginOp" 'd["token"]')

peticion POST /api/auth/login '{"email":"despachador@kawa.local","clave":"despacho123"}' "$TMP/loginDes"
comprobar 200 "$TMP/loginDes" "login despachador"
TOKEN_DES=$(json "$TMP/loginDes" 'd["token"]')

peticion POST /api/auth/registro '{"nombre":"Prueba Corta","email":"corta@kawa.local","clave":"1234567"}' "$TMP/registroCorto"
comprobar 400 "$TMP/registroCorto" "rechaza clave de menos de 8 caracteres"

# --- Confirmación de correo y recuperación ---------------------------
peticion GET /api/auth/config "" "$TMP/authConfig"
comprobar 200 "$TMP/authConfig" "GET /api/auth/config"
if [ "$(json "$TMP/authConfig" 'isinstance(d.get("correo",{}).get("modo"),str) and isinstance(d.get("google",{}).get("habilitado"),bool)')" = "True" ]; then
    ok "la configuración de acceso informa correo y Google"
else
    mal "la configuración de acceso está incompleta"
fi

CORREO_PRUEBA="prueba-$(date +%s)-$RANDOM@kawa.local"
peticion POST /api/auth/registro "{\"nombre\":\"Cuenta Sin Confirmar\",\"email\":\"$CORREO_PRUEBA\",\"clave\":\"prueba12345\",\"telefono\":\"0424-1112233\",\"cedula\":\"12345678\"}" "$TMP/registroNuevo"
comprobar 201 "$TMP/registroNuevo" "registro crea la cuenta sin abrir sesión"
if [ "$(json "$TMP/registroNuevo" 'd.get("requiereConfirmacion") is True and d.get("token") is None')" = "True" ]; then
    ok "el registro pide confirmar el correo antes de entrar"
else
    mal "el registro abrió sesión o no pidió confirmación"
fi

peticion POST /api/auth/login "{\"email\":\"$CORREO_PRUEBA\",\"clave\":\"prueba12345\"}" "$TMP/loginSinVerificar"
comprobar 403 "$TMP/loginSinVerificar" "login bloqueado si el correo no está confirmado"
if [ "$(json "$TMP/loginSinVerificar" 'd.get("codigo")')" = "CORREO_SIN_VERIFICAR" ]; then
    ok "el login sin confirmar trae código CORREO_SIN_VERIFICAR"
else
    mal "el login sin confirmar no trae el código esperado"
fi

peticion POST /api/auth/reenviar-verificacion "{\"email\":\"$CORREO_PRUEBA\"}" "$TMP/reenviar"
comprobar 200 "$TMP/reenviar" "reenviar confirmación responde 200"

peticion POST /api/auth/reenviar-verificacion '{"email":"no-existe-jamas@kawa.local"}' "$TMP/reenviarNo"
comprobar 200 "$TMP/reenviarNo" "reenviar no delata si el correo existe"

peticion POST /api/auth/recuperar "{\"email\":\"$CORREO_PRUEBA\"}" "$TMP/recuperar"
comprobar 200 "$TMP/recuperar" "pedir recuperación responde 200"
peticion POST /api/auth/recuperar '{"email":"no-existe-jamas@kawa.local"}' "$TMP/recuperarNo"
comprobar 200 "$TMP/recuperarNo" "recuperación no delata si el correo existe"

peticion POST /api/auth/verificar '{"token":"inventado"}' "$TMP/verificarMalo"
comprobar 400 "$TMP/verificarMalo" "rechaza token de confirmación inventado"
if [ "$(json "$TMP/verificarMalo" 'd.get("codigo")')" = "TOKEN_INVALIDO" ]; then ok "token de confirmación inválido trae código"; else mal "falta el código TOKEN_INVALIDO"; fi

peticion POST /api/auth/restablecer '{"token":"inventado","clave":"nueva12345"}' "$TMP/restablecerMalo"
comprobar 400 "$TMP/restablecerMalo" "rechaza token de recuperación inventado"

peticion POST /api/auth/restablecer '{"token":"inventado","clave":"corta"}' "$TMP/restablecerCorta"
comprobar 400 "$TMP/restablecerCorta" "rechaza clave corta al restablecer"

if [ "$(json "$TMP/authConfig" 'd["google"]["habilitado"]')" = "False" ]; then
    peticion POST /api/auth/google '{"credential":"inventado.inventado.inventado"}' "$TMP/googleSinConfig"
    comprobar 503 "$TMP/googleSinConfig" "Google sin configurar avisa 503"
    if [ "$(json "$TMP/googleSinConfig" 'd.get("codigo")')" = "GOOGLE_NO_CONFIGURADO" ]; then
        ok "Google sin configurar trae código GOOGLE_NO_CONFIGURADO"
    else
        mal "Google sin configurar no trae el código esperado"
    fi
else
    ok "Google está configurado: se omite la prueba de 503"
fi

# --- Pedido de invitado ----------------------------------------------
peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Prueba cantidad","cantidad":0}' "$TMP/ordenCant"
comprobar 400 "$TMP/ordenCant" "rechaza cantidad cero"

peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Prueba url","urlModelo":"javascript:alert(1)"}' "$TMP/ordenUrl"
comprobar 400 "$TMP/ordenUrl" "rechaza URL de modelo que no es http(s)"

peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Confirmar sin dirección","nombreReceptor":"Ana Pérez"}' "$TMP/ordenSinDir"
comprobar 400 "$TMP/ordenSinDir" "confirmar sin dirección de entrega se rechaza"

peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Confirmar sin receptor","direccionEntrega":"Calle 1, Barinas"}' "$TMP/ordenSinReceptor"
comprobar 400 "$TMP/ordenSinReceptor" "confirmar sin nombre del receptor se rechaza"

peticion POST /api/ordenes '{"tipo":"reconocimiento_2d","detalle":"Prueba API","cantidad":1,"total":1,"nombreReceptor":"Pedro Invitado","direccionEntrega":"Calle 8, casa 3, Barinas"}' "$TMP/ordenInvitado"
comprobar 201 "$TMP/ordenInvitado" "invitado crea pedido"
ID_INVITADO=$(json "$TMP/ordenInvitado" 'd["orden"]["id"]')
TOKEN_GUEST=$(json "$TMP/ordenInvitado" 'd["orden"]["invitadoToken"]')

if [ "$(json "$TMP/ordenInvitado" 'd["orden"]["total"]')" = "12" ]; then
    ok "el servidor ignora el total enviado por el navegador"
else
    mal "el servidor aceptó el total del navegador"
fi

if [ "$(json "$TMP/ordenInvitado" 'd["orden"]["nombreReceptor"] + " | " + d["orden"]["direccionEntrega"]')" = "Pedro Invitado | Calle 8, casa 3, Barinas" ]; then
    ok "el pedido guarda el receptor y la dirección de entrega"
else
    mal "el pedido no guardó los datos de entrega"
fi

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verInvitado" "" "x-invitado-token: $TOKEN_GUEST"
comprobar 200 "$TMP/verInvitado" "invitado ve su pedido (token por cabecera)"

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verAjeno"
comprobar 403 "$TMP/verAjeno" "sin token no ve el pedido"

peticion GET "/api/ordenes/abc" "" "$TMP/idMalo" "" "x-invitado-token: $TOKEN_GUEST"
comprobar 400 "$TMP/idMalo" "rechaza id de pedido no numérico"

peticion GET "/api/ordenes/$ID_INVITADO?invitadoToken=$TOKEN_GUEST" "" "$TMP/verQuery"
comprobar 403 "$TMP/verQuery" "el token por URL ya no sirve"

peticion POST "/api/ordenes/$ID_INVITADO/mensajes" '{"texto":"Hola"}' "$TMP/msgGuest" "" "x-invitado-token: $TOKEN_GUEST"
comprobar 201 "$TMP/msgGuest" "invitado escribe en el chat"

peticion POST /api/ordenes/vincular "{\"invitadoToken\":\"$TOKEN_GUEST\"}" "$TMP/vincular" "$TOKEN_CLIENTE"
comprobar 200 "$TMP/vincular" "cliente vincula el pedido"
if [ "$(json "$TMP/vincular" 'd["vinculadas"]')" -ge 1 ]; then ok "vinculó al menos un pedido"; else mal "no vinculó nada"; fi

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verViejo" "" "x-invitado-token: $TOKEN_GUEST"
comprobar 403 "$TMP/verViejo" "el token de invitado deja de servir tras vincular"

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verContacto" "$TOKEN_CLIENTE"
comprobar 200 "$TMP/verContacto" "el cliente ve el pedido vinculado"
if [ "$(json "$TMP/verContacto" 'd["orden"]["clienteTelefono"] + " | " + d["orden"]["clienteCedula"]')" = "0424-0000004 | 12345678" ]; then
    ok "el pedido trae teléfono y cédula del cliente para el despacho"
else
    mal "el pedido no trae los datos de contacto del cliente"
fi

peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Borrador sin cuenta","estado":"Borrador"}' "$TMP/borradorInvitado"
comprobar 401 "$TMP/borradorInvitado" "un invitado no guarda borradores"

peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Borrador del cliente","estado":"Borrador"}' "$TMP/borradorCliente" "$TOKEN_CLIENTE"
comprobar 201 "$TMP/borradorCliente" "el cliente guarda un borrador"
if [ "$(json "$TMP/borradorCliente" 'd["orden"]["estado"]')" = "Borrador" ]; then
    ok "el borrador queda en estado Borrador"
else
    mal "el borrador no quedó en Borrador"
fi

peticion POST /api/ordenes '{"tipo":"llavero","detalle":"Estado inventado","estado":"Entregado"}' "$TMP/estadoInicialMalo" "$TOKEN_CLIENTE"
comprobar 400 "$TMP/estadoInicialMalo" "rechaza un estado inicial que no es Borrador ni Pendiente de Pago"

# --- Panel del taller -------------------------------------------------
peticion GET /api/ordenes "" "$TMP/ordenesOp" "$TOKEN_OP"
comprobar 200 "$TMP/ordenesOp" "operador lista todas las órdenes"

peticion GET /api/usuarios "" "$TMP/usuariosOp" "$TOKEN_OP"
comprobar 403 "$TMP/usuariosOp" "operador no lista usuarios"

peticion GET /api/usuarios "" "$TMP/usuariosAdmin" "$TOKEN_ADMIN"
comprobar 200 "$TMP/usuariosAdmin" "admin lista usuarios"

peticion POST /api/usuarios '{"nombre":"Otro Cliente","email":"otro@kawa.local","clave":"otro12345","rol":"cliente"}' "$TMP/crearComoCliente" "$TOKEN_CLIENTE"
comprobar 403 "$TMP/crearComoCliente" "un cliente no crea usuarios"

peticion POST /api/usuarios '{"nombre":"Otro Cliente","email":"otro@kawa.local","clave":"otro12345","rol":"cliente"}' "$TMP/crearOtro" "$TOKEN_ADMIN"
if [ "$(cat "$TMP/crearOtro.status")" = "201" ] || [ "$(cat "$TMP/crearOtro.status")" = "409" ]; then
    ok "admin crea usuario (o ya existía)"
else
    mal "admin no pudo crear usuario (HTTP $(cat "$TMP/crearOtro.status"))"
fi

peticion POST /api/auth/login '{"email":"otro@kawa.local","clave":"otro12345"}' "$TMP/loginOtro"
comprobar 200 "$TMP/loginOtro" "login del cliente nuevo"
TOKEN_OTRO=$(json "$TMP/loginOtro" 'd["token"]')

peticion PATCH /api/yo/perfil '{"nombre":"Otro Cliente","telefono":"0424-9999999","cedula":"12345678"}' "$TMP/perfilOtro" "$TOKEN_OTRO"
comprobar 200 "$TMP/perfilOtro" "el cliente completa su perfil"
if [ "$(json "$TMP/perfilOtro" 'd["usuario"]["perfil_completo"] is True')" = "True" ]; then
    ok "el perfil queda marcado como completo"
else
    mal "el perfil no quedó completo"
fi

peticion PATCH /api/yo/perfil '{"telefono":"123","cedula":"12345678"}' "$TMP/perfilMalo" "$TOKEN_OTRO"
comprobar 400 "$TMP/perfilMalo" "rechaza teléfono inválido al completar perfil"

peticion GET /api/ordenes "" "$TMP/ordenesOtro" "$TOKEN_OTRO"
comprobar 200 "$TMP/ordenesOtro" "el cliente nuevo lista sus pedidos"
if [ "$(json "$TMP/ordenesOtro" 'len(d["ordenes"])')" = "0" ]; then
    ok "el cliente nuevo no ve pedidos ajenos"
else
    mal "el cliente nuevo ve pedidos ajenos"
fi

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verOtro" "$TOKEN_OTRO"
comprobar 403 "$TMP/verOtro" "otro cliente no puede abrir el pedido"

peticion PATCH /api/usuarios/1/rol '{"rol":"cliente"}' "$TMP/demoverAdmin" "$TOKEN_ADMIN"
comprobar 400 "$TMP/demoverAdmin" "no deja el sistema sin administrador"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"En Cola"}' "$TMP/estado1" "$TOKEN_OP"
comprobar 200 "$TMP/estado1" "operador pone En Cola"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Imprimiendo"}' "$TMP/estado2" "$TOKEN_OP"
comprobar 200 "$TMP/estado2" "operador pone Imprimiendo"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"En Cola"}' "$TMP/estadoAtras" "$TOKEN_OP"
comprobar 409 "$TMP/estadoAtras" "operador no devuelve el pedido a un estado anterior"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Enviado"}' "$TMP/estadoOp" "$TOKEN_OP"
comprobar 403 "$TMP/estadoOp" "operador no puede enviar"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Enviado"}' "$TMP/estadoDes1" "$TOKEN_DES"
comprobar 409 "$TMP/estadoDes1" "despachador no envía si no está listo"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Listo para Entrega"}' "$TMP/estado3" "$TOKEN_OP"
comprobar 200 "$TMP/estado3" "operador pone Listo para Entrega"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Enviado"}' "$TMP/estado4" "$TOKEN_DES"
comprobar 200 "$TMP/estado4" "despachador pone Enviado"

peticion PATCH "/api/ordenes/$ID_INVITADO/estado" '{"estado":"Entregado"}' "$TMP/estado5" "$TOKEN_DES"
comprobar 200 "$TMP/estado5" "despachador pone Entregado"

peticion POST "/api/ordenes/$ID_INVITADO/mensajes" '{"texto":"Voy con tu pedido"}' "$TMP/msgOp" "$TOKEN_OP"
comprobar 201 "$TMP/msgOp" "operador responde en el chat"

peticion GET "/api/ordenes/$ID_INVITADO" "" "$TMP/verFinal" "$TOKEN_CLIENTE"
comprobar 200 "$TMP/verFinal" "cliente ya ve el pedido vinculado"
if [ "$(json "$TMP/verFinal" 'len(d["orden"]["mensajes"])')" -ge 2 ]; then ok "chat conserva los dos mensajes"; else mal "chat incompleto"; fi
if [ "$(json "$TMP/verFinal" 'd["orden"]["estado"]')" = "Entregado" ]; then ok "el estado llegó a Entregado"; else mal "estado final incorrecto"; fi

peticion GET /api/resumen "" "$TMP/resumen" "$TOKEN_ADMIN"
comprobar 200 "$TMP/resumen" "admin ve el resumen por estado"

# --- IA del cotizador -------------------------------------------------
# La 2D es pública (invitados); la 3D exige sesión. Las pruebas no gastan
# cuota real: si las claves están puestas, solo se comprueba el contrato.
peticion GET /api/ia/estado "" "$TMP/iaEstado"
comprobar 200 "$TMP/iaEstado" "GET /api/ia/estado"
if [ "$(json "$TMP/iaEstado" 'isinstance(d.get("texto"),bool) and isinstance(d.get("imagen"),bool) and isinstance(d.get("modelo3d"),bool) and isinstance(d.get("modelos"),dict)')" = "True" ]; then
    ok "el estado de IA informa texto, 2D y 3D"
else
    mal "el estado de IA está incompleto"
fi

peticion POST /api/ia/prompt '{}' "$TMP/iaPromptVacio"
comprobar 400 "$TMP/iaPromptVacio" "rechaza un prompt de IA vacío"

peticion POST /api/ia/prompt '{"prompt":"letrero con la letra K","tipo":"letrero_neon","contexto":"estilo taller"}' "$TMP/iaPrompt"
comprobar 200 "$TMP/iaPrompt" "arma el prompt para la imagen"
if [ "$(json "$TMP/iaPrompt" '"letra K" in d.get("prompt","") or "letra K" in d.get("prompt","").lower()')" = "True" ]; then
    ok "el prompt conserva la idea del cliente"
else
    mal "el prompt perdió la idea del cliente"
fi

if [ "$(json "$TMP/iaEstado" 'd["imagen"]')" = "True" ]; then
    ok "imagen 2D configurada: la prueba no gasta cuota real"
else
    peticion POST /api/ia/imagen-2d '{"prompt":"un llavero con la letra K"}' "$TMP/ia2d"
    comprobar 503 "$TMP/ia2d" "la imagen 2D avisa que falta configurar la IA"
    if [ "$(json "$TMP/ia2d" 'd.get("codigo")')" = "IA_NO_CONFIGURADA" ]; then
        ok "la imagen 2D trae código IA_NO_CONFIGURADA"
    else
        mal "la imagen 2D no trae el código esperado"
    fi
fi

peticion POST /api/ia/modelo-3d '{"imagen":"data:image/png;base64,AAAA"}' "$TMP/ia3dAnon"
comprobar 401 "$TMP/ia3dAnon" "el modelo 3D exige sesión"

if [ "$(json "$TMP/iaEstado" 'd["modelo3d"]')" = "True" ]; then
    ok "modelo 3D configurado: la prueba no lanza una generación real"
else
    peticion POST /api/ia/modelo-3d '{"imagen":"data:image/png;base64,AAAA"}' "$TMP/ia3dCliente" "$TOKEN_CLIENTE"
    comprobar 503 "$TMP/ia3dCliente" "el modelo 3D avisa que falta HF_TOKEN"
fi

# --- Rutas privadas y sesión -----------------------------------------
CODIGO=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/server/index.js")
if [ "$CODIGO" = "404" ]; then ok "no expone el código del servidor"; else mal "expone /server ($CODIGO)"; fi

CODIGO=$(curl -s --path-as-is -o /dev/null -w '%{http_code}' "$BASE/%73erver/index.js")
if [ "$CODIGO" = "404" ]; then ok "no cae en el bypass con %73erver"; else mal "bypass con %73erver ($CODIGO)"; fi

peticion GET /api/yo "" "$TMP/yoMalo" "tokeninventado"
comprobar 401 "$TMP/yoMalo" "rechaza token inventado"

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
