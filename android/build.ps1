# Compila Compositor.apk sin Gradle (mismo método que IetArcade/build.ps1).
# Uso:  powershell -ExecutionPolicy Bypass -File Compositor\android\build.ps1
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$web  = Split-Path $root -Parent
$sdk  = "$env:LOCALAPPDATA\Android\Sdk"
$bt   = "$sdk\build-tools\34.0.0"
$jar  = "$sdk\platforms\android-34\android.jar"
$jbr  = "C:\Program Files\Android\Android Studio\jbr\bin"
$out  = "$root\build"
$ks   = Join-Path (Split-Path $web -Parent) "RetroBoot\debug.keystore"

# d8 necesita Java 11+; el java del sistema es el 8.
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:PATH = "$jbr;$env:PATH"

function Run { param($exe) & $exe @args; if ($LASTEXITCODE -ne 0) { throw "Fallo: $exe" } }

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\classes", "$out\res", "$out\assets\web\js" | Out-Null

# 1. La app web va dentro del APK como assets/web
foreach ($f in 'index.html', 'style.css', 'manifest.json', 'icon.svg', 'version.json') { Copy-Item "$web\$f" "$out\assets\web\$f" }
Copy-Item "$web\js\*.js" "$out\assets\web\js\"

# 2. Recursos (ícono) y empaquetado base
Run "$bt\aapt2.exe" compile --dir "$root\res" -o "$out\res\res.zip"
Run "$bt\aapt2.exe" link -o "$out\base.apk" -I $jar --manifest "$root\AndroidManifest.xml" `
    -R "$out\res\res.zip" --auto-add-overlay --min-sdk-version 21 --target-sdk-version 34

# 3. Código Java -> dex
Run "$jbr\javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath $jar -d "$out\classes" (Get-ChildItem "$root\src" -Recurse -Filter *.java).FullName
Run "$bt\d8.bat" --lib $jar --min-api 21 --output $out (Get-ChildItem "$out\classes" -Recurse -Filter *.class).FullName
Push-Location $out
# Los assets se agregan con jar (aapt2 -A en Windows guarda rutas con "\" y Android no las encuentra)
Run "$jbr\jar.exe" uf base.apk classes.dex assets
Pop-Location

# 4. Firma (la clave no se guarda en git: se crea en cada máquina)
if (-not (Test-Path $ks)) {
    New-Item -ItemType Directory -Force (Split-Path $ks) | Out-Null
    Run "$jbr\keytool.exe" -genkeypair -keystore $ks -storepass android -keypass android -alias key -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=IetGames"
}
Run "$bt\zipalign.exe" -f 4 "$out\base.apk" "$out\aligned.apk"
Run "$bt\apksigner.bat" sign --ks $ks --ks-pass pass:android --key-pass pass:android --out "$out\Compositor.apk" "$out\aligned.apk"
"OK: $out\Compositor.apk"
