package com.ecoservicio.compositor;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;

/**
 * Abre la app web del Compositor (empaquetada en assets/web) dentro de un WebView.
 * Se sirve desde un origen https ficticio para que IndexedDB y el portapapeles funcionen.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String INICIO = "https://" + HOST + "/index.html";
    private static final int REQ_ABRIR = 1, REQ_GUARDAR = 2, REQ_MIC = 3;
    private static final int FONDO = 0xff0e0e16;
    // De aquí se descargan las actualizaciones (GitHub Pages del repositorio público)
    private static final String SITIO = "https://felipeechavarria.github.io/compositor/";
    private static final String DESCARGAS_PERMITIDAS = "https://github.com/felipeechavarria/compositor/";

    private WebView web;
    private ValueCallback<Uri[]> archivoCallback;
    private byte[] datosPendientes;
    private PermissionRequest permisoPendiente;
    private ByteArrayOutputStream binario;
    private SharedPreferences prefs;
    private File dirWeb;
    private volatile boolean usarDescargada;
    private volatile String avisoPendiente = "{}";

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(FONDO);
            getWindow().setNavigationBarColor(FONDO);
        }
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        web = new WebView(this);
        web.setBackgroundColor(FONDO);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Puente(), "AndroidApp");
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new Chrome());

        prefs = getSharedPreferences("compositor", MODE_PRIVATE);
        dirWeb = new File(getFilesDir(), "web");
        // La copia descargada solo se usa si es más nueva que la que trae el APK
        usarDescargada = prefs.getInt("web", 0) > versionIncluida() && new File(dirWeb, "index.html").exists();

        if (estado != null) web.restoreState(estado);
        if (web.getUrl() == null) web.loadUrl(INICIO);
        new Thread(new Runnable() { @Override public void run() { revisarActualizacion(); } }).start();
    }

    // ---------- Actualización automática ----------
    private int versionIncluida() {
        try (InputStream in = getAssets().open("web/version.json")) {
            return new JSONObject(leer(in)).optInt("web", 0);
        } catch (Exception e) { return 0; }
    }

    private int versionWebActual() {
        return Math.max(versionIncluida(), prefs.getInt("web", 0));
    }

    private int versionApp() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
        catch (Exception e) { return 0; }
    }

    private static String leer(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        return b.toString("UTF-8");
    }

    private static HttpURLConnection abrir(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode() + " en " + url);
        return c;
    }

    private static void descargar(String url, File destino) throws IOException {
        destino.getParentFile().mkdirs();
        HttpURLConnection c = abrir(url);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(destino)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } finally { c.disconnect(); }
    }

    private static void borrar(File f) {
        if (f.isDirectory()) { File[] hijos = f.listFiles(); if (hijos != null) for (File h : hijos) borrar(h); }
        f.delete();
    }

    private void revisarActualizacion() {
        try {
            HttpURLConnection c = abrir(SITIO + "version.json?t=" + System.currentTimeMillis());
            String texto;
            try (InputStream in = c.getInputStream()) { texto = leer(in); } finally { c.disconnect(); }
            JSONObject v = new JSONObject(texto);
            JSONObject aviso = new JSONObject();
            int miApp = versionApp();

            JSONObject apk = v.optJSONObject("apk");
            if (apk != null && apk.optInt("versionCode") > miApp && apk.optString("url").startsWith(DESCARGAS_PERMITIDAS)) {
                aviso.put("apk", apk);
            }
            int webNueva = v.optInt("web", 0);
            if (webNueva > versionWebActual() && v.optInt("apkMin", 0) <= miApp) {
                File nueva = new File(getFilesDir(), "web_nueva");
                borrar(nueva);
                JSONArray archivos = v.getJSONArray("archivos");
                for (int i = 0; i < archivos.length(); i++) {
                    String ruta = archivos.getString(i);
                    if (!ruta.matches("[A-Za-z0-9_\\-]+(/[A-Za-z0-9_\\-]+)*\\.[a-z]+")) throw new IOException("ruta rara: " + ruta);
                    descargar(SITIO + ruta + "?v=" + webNueva, new File(nueva, ruta));
                }
                try (OutputStream out = new FileOutputStream(new File(nueva, "version.json"))) { out.write(texto.getBytes("UTF-8")); }
                // se cambia solo cuando todo se descargó bien
                File vieja = new File(getFilesDir(), "web_vieja");
                borrar(vieja);
                if (dirWeb.exists() && !dirWeb.renameTo(vieja)) throw new IOException("no se pudo mover la versión anterior");
                if (!nueva.renameTo(dirWeb)) { vieja.renameTo(dirWeb); throw new IOException("no se pudo instalar la versión nueva"); }
                borrar(vieja);
                prefs.edit().putInt("web", webNueva).apply();
                usarDescargada = true;
                aviso.put("web", webNueva);
            }
            if (aviso.length() > 0) {
                avisoPendiente = aviso.toString();
                final String js = "window.avisoActualizacion && window.avisoActualizacion(" + avisoPendiente + ")";
                runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript(js, null); } });
            }
        } catch (Exception e) {
            // sin internet o sin publicación todavía: se sigue con la versión que hay
            android.util.Log.i("Compositor", "Sin actualización: " + e.getMessage());
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle salida) {
        super.onSaveInstanceState(salida);
        web.saveState(salida);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.guardarAndroid && window.guardarAndroid()", null);
    }

    @Override
    public void onBackPressed() {
        // La página cierra menús/diálogos; si no había nada abierto, salimos.
        web.evaluateJavascript("window.atrasAndroid ? window.atrasAndroid() : false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (!"true".equals(v)) MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    protected void onActivityResult(int req, int codigo, Intent datos) {
        super.onActivityResult(req, codigo, datos);
        if (req == REQ_ABRIR) {
            if (archivoCallback == null) return;
            Uri[] r = null;
            if (codigo == RESULT_OK && datos != null) {
                if (datos.getClipData() != null && datos.getClipData().getItemCount() > 0) {
                    r = new Uri[]{datos.getClipData().getItemAt(0).getUri()};
                } else if (datos.getData() != null) {
                    r = new Uri[]{datos.getData()};
                }
            }
            archivoCallback.onReceiveValue(r);
            archivoCallback = null;
        } else if (req == REQ_GUARDAR) {
            byte[] bytes = datosPendientes;
            datosPendientes = null;
            if (codigo != RESULT_OK || datos == null || datos.getData() == null || bytes == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(datos.getData(), "wt")) {
                if (out == null) throw new IOException("sin salida");
                out.write(bytes);
                aviso("Archivo guardado");
            } catch (IOException e) {
                aviso("No se pudo guardar: " + e.getMessage());
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] permisos, int[] resultados) {
        super.onRequestPermissionsResult(req, permisos, resultados);
        if (req != REQ_MIC || permisoPendiente == null) return;
        if (resultados.length > 0 && resultados[0] == PackageManager.PERMISSION_GRANTED) {
            permisoPendiente.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            permisoPendiente.deny();
            aviso("Sin permiso de micrófono no se puede grabar");
        }
        permisoPendiente = null;
    }

    private boolean tieneMicrofono() {
        return Build.VERSION.SDK_INT < 23
                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void pedirGuardar(final String nombre, final String mime, final byte[] bytes) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                datosPendientes = bytes;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_TITLE, nombre);
                try {
                    startActivityForResult(i, REQ_GUARDAR);
                } catch (ActivityNotFoundException e) {
                    datosPendientes = null;
                    aviso("No se puede guardar en este dispositivo");
                }
            }
        });
    }

    private void aviso(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    private static String tipo(String ruta) {
        if (ruta.endsWith(".html")) return "text/html";
        if (ruta.endsWith(".js")) return "text/javascript";
        if (ruta.endsWith(".css")) return "text/css";
        if (ruta.endsWith(".json")) return "application/json";
        if (ruta.endsWith(".svg")) return "image/svg+xml";
        if (ruta.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    private class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String ruta = u.getPath();
            if (ruta == null || ruta.equals("/")) ruta = "/index.html";
            try {
                File f = new File(dirWeb, ruta.substring(1));
                InputStream in = usarDescargada && f.isFile() && !ruta.contains("..")
                        ? new FileInputStream(f) : getAssets().open("web" + ruta);
                return new WebResourceResponse(tipo(ruta), "utf-8", in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "No encontrado", null,
                        new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(final PermissionRequest req) {
            boolean audio = false;
            for (String r : req.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
            if (!audio || !HOST.equals(req.getOrigin().getHost())) { req.deny(); return; }
            if (tieneMicrofono()) {
                req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else if (Build.VERSION.SDK_INT >= 23) {
                if (permisoPendiente != null) permisoPendiente.deny();
                permisoPendiente = req;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            } else req.deny();
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (archivoCallback != null) archivoCallback.onReceiveValue(null);
            archivoCallback = cb;
            String acepta = Arrays.toString(p.getAcceptTypes()).toLowerCase();
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType(acepta.contains("audio") ? "audio/*" : "*/*");
            try {
                startActivityForResult(Intent.createChooser(i, acepta.contains("audio") ? "Elige la pista" : "Elige el archivo"), REQ_ABRIR);
            } catch (ActivityNotFoundException e) {
                archivoCallback = null;
                aviso("No hay una app para elegir archivos");
                return false;
            }
            return true;
        }
    }

    /** Funciones que la página puede llamar como window.AndroidApp.xxx() */
    private class Puente {
        @JavascriptInterface
        public void guardarArchivo(String nombre, String texto) {
            try { pedirGuardar(nombre, "text/plain", texto.getBytes("UTF-8")); } catch (IOException ignored) { }
        }

        // Archivos binarios (WAV de la voz) llegan por partes en base64
        @JavascriptInterface
        public void binarioInicio() { binario = new ByteArrayOutputStream(); }

        @JavascriptInterface
        public void binarioParte(String base64) {
            if (binario == null) binario = new ByteArrayOutputStream();
            byte[] b = Base64.decode(base64, Base64.DEFAULT);
            binario.write(b, 0, b.length);
        }

        @JavascriptInterface
        public void binarioFin(String nombre, String mime) {
            if (binario == null) return;
            byte[] b = binario.toByteArray();
            binario = null;
            pedirGuardar(nombre, mime, b);
        }

        @JavascriptInterface
        public String estadoActualizacion() { return avisoPendiente; }

        @JavascriptInterface
        public String version() {
            return "app " + versionApp() + " · web " + versionWebActual();
        }

        @JavascriptInterface
        public void recargar() {
            try { JSONObject a = new JSONObject(avisoPendiente); a.remove("web"); avisoPendiente = a.toString(); } catch (Exception ignored) { }
            runOnUiThread(new Runnable() { @Override public void run() { web.clearCache(true); web.reload(); } });
        }

        @JavascriptInterface
        public void abrirDescarga(String url) {
            if (url == null || !url.startsWith(DESCARGAS_PERMITIDAS)) return;
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException ignored) { }
        }

        @JavascriptInterface
        public void copiar(String texto) {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Compositor", texto));
        }
    }
}
