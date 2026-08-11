# Margarita Guevara — versión Node.js (sin PHP, sin MySQL, sin compilar nada)

Esta versión de la tienda corre con **Node.js** y guarda todo en un
archivo local de texto dentro de la carpeta `data/` — no necesitas
instalar MySQL, ni SQLite, ni ningún motor de base de datos aparte.

> **Arreglo reciente:** antes esta tienda usaba una librería
> (`better-sqlite3`) que necesita compilar código en tu computador al
> instalar — eso fallaba muy seguido en Windows si no tenías
> herramientas de desarrollo instaladas. Ya se reemplazó por un
> sistema simple basado en un archivo de texto (`data/tienda.json`),
> sin nada que compilar. El resto de la tienda funciona exactamente
> igual.

## Requisitos

- Tener **Node.js** instalado (versión 18 o superior). Descárgalo de
  https://nodejs.org (elige la versión "LTS"). Eso es lo único que
  necesitas instalar en tu computador.

## Pasos para arrancar

### Con doble clic (más fácil)

- **Windows**: doble clic en `iniciar-tienda-windows.bat`.
- **Mac**: doble clic en `iniciar-tienda-mac.command`.
  - Si Mac avisa que es de un "desarrollador no identificado": clic
    derecho sobre el archivo → **Abrir** → confirmar **Abrir**. Solo
    la primera vez.

La primera vez instala solo (tarda un poco) y abre tu navegador en
la tienda automáticamente. Las siguientes veces abre directo. Para
apagar la tienda, cierra esa ventana negra.

### Por terminal (alternativa)

1. Abre una terminal dentro de esta carpeta (`tienda-node`).
2. Instala las dependencias (solo la primera vez):
   ```
   npm install
   ```
3. Arranca el servidor:
   ```
   npm start
   ```
4. Abre tu navegador en:
   ```
   http://localhost:3000
   ```

## Qué se crea la primera vez

Al arrancar por primera vez, el servidor crea automáticamente:

- El archivo de datos `data/tienda.json` (usuarios, productos y
  ajustes de la tienda).
- Los 8 productos de ejemplo (con las sandalias planas incluidas).
- Una cuenta de administradora de prueba:
  - **Correo:** admin@margaritaguevara.com
  - **Contraseña:** Admin123!

Entra al panel de administración en:
```
http://localhost:3000/admin/index.html
```

## Cambiar el código secreto de administradora

Abre `server.js` y busca esta línea cerca del principio:

```js
const ADMIN_SIGNUP_CODE = process.env.ADMIN_SIGNUP_CODE || "CAMBIA-ESTE-CODIGO-2026";
```

Cambia el texto `"CAMBIA-ESTE-CODIGO-2026"` por tu propia palabra
secreta. La necesitarás en el formulario de "Crear cuenta" (campo
"Código de administradora") para que una cuenta nueva quede como
administradora.

## Elimina la cuenta de prueba

Una vez tengas tu propia cuenta de administradora, abre el archivo
`data/tienda.json` con el Bloc de notas y borra el bloque del usuario
con correo `admin@margaritaguevara.com` dentro de `"users"` (o pídeme
ayuda y te lo dejo listo).

## Si quieres mudar la tienda a otro computador

Copia toda esta carpeta completa (incluyendo `data/`, que es donde
está guardada tu información) al nuevo lugar.

## Publicarla en internet más adelante

Cuando quieras que la tienda sea accesible por internet (no solo en
tu computador), puedes subir esta misma carpeta a un servicio como
Render, Railway o un VPS que soporte Node.js — avísame si llegas a
ese punto y te ayudo con esos pasos.
