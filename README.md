# Compositor

App web (instalable en el celular) para escribir canciones:

- **Diccionario de rimas en español**: rima consonante y asonante, filtro por sílabas, ~14.000 palabras
  (incluye conjugaciones) más las palabras de tus propias letras.
- **Reproductor de la pista** con forma de onda, zoom (Todo / 20 s / 6 s), velocidad, bucle A‑B y «repetir verso».
- **Sincronización**: en modo ⏱ Sincronizar das play y tocas MARCAR al inicio de cada verso.
  Luego el verso que suena se ilumina, como karaoke. Ajuste fino con −0.1 / +0.1.
- **Grabar voz en un canal aparte**: «● Grabar» reproduce el beat y graba tu voz como una toma separada
  (el beat no se modifica). Varias tomas por canción, volumen de pista y voz, ajuste de sincronía en ms
  y exportación de la voz sola en **WAV alineado al segundo 0:00 del beat** (para mezclar después).
- **Estudio de beats** (🥁): batería por pasos, bajo y melodía, patrones y orden de la canción.
  Además de los sonidos sintetizados trae **14 instrumentos reales** (piano de cola, guitarras, bajo
  eléctrico, contrabajo, violín, chelo, flauta, saxofón, trompeta, arpa, xilófono, órgano) que se
  descargan la primera vez que se eligen. Grabaciones de
  [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) (Nicholaus Brosowsky, CC BY 3.0),
  recortadas y comprimidas con `herramientas/preparar_sonidos.py`.
- **Copiar notas de un audio** (🎸 en el estudio): de un pedazo de una instrumental saca tempo, tono y notas
  aproximadas y las pone en patrones nuevos (melodía, bajo o ambos). Usa
  [Basic Pitch](https://github.com/spotify/basic-pitch-ts) de Spotify (Apache 2.0) con TensorFlow.js,
  empaquetado en `vendor/detector/` y descargado solo al usarlo.
- Conteo de **sílabas** por verso (con o sin sinalefas) y **colores** para los versos que riman entre sí.
- Todo se guarda en el dispositivo (IndexedDB), incluida la pista. Exporta e importa **.lrc** (letra sincronizada) y .txt.

## Ejecutar

```bash
node Compositor/serve.js
```

Abre http://localhost:4321. El servidor también muestra la dirección para abrirla desde el celular en la misma red Wi‑Fi.

> Para **instalarla** en el celular como app (y que funcione sin internet) tiene que servirse por HTTPS,
> por ejemplo publicando la carpeta `Compositor/` en GitHub Pages, Netlify o Cloudflare Pages. Son archivos estáticos, no requiere servidor.

## APK para Android

```bash
powershell -ExecutionPolicy Bypass -File Compositor/android/build.ps1
```

Genera `Compositor/android/build/Compositor.apk` (no usa Gradle, igual que IetArcade). Necesita Android Studio
instalado (usa su SDK 34 y su Java). La app web va dentro del APK y funciona sin internet.
Para instalar: pasa el APK al celular y ábrelo (permite «instalar apps desconocidas»), o con cable:

```bash
adb install -r Compositor/android/build/Compositor.apk
```

Si cambias algo en `index.html`, `style.css` o `js/`, vuelve a correr el script para actualizar el APK.

## Archivos

- `index.html`, `style.css` — interfaz (pensada primero para celular)
- `js/rimas.js` — motor de rimas: sílabas, acento, terminación consonante y asonante
- `js/palabras.js` — diccionario base (se puede ampliar agregando palabras a las listas)
- `js/db.js` — guardado local
- `js/app.js` — reproductor, onda, editor y sincronización
- `sw.js`, `manifest.json` — modo app/offline
