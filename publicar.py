"""Publica el Compositor en GitHub para que la app se actualice sola.

Uso:
    python Compositor/publicar.py "qué cambió"          -> mejoras de la app (llegan solas al celular)
    python Compositor/publicar.py "qué cambió" --apk    -> además compila y publica un APK nuevo
                                                          (solo si cambió algo de la parte Android)

El código público vive en https://github.com/felipeechavarria/compositor y la app web en
https://felipeechavarria.github.io/compositor/ . La firma del APK es RetroBoot/debug.keystore:
sin ella no se puede instalar una versión nueva encima de la que ya está en el celular.
"""
import json
import pathlib
import re
import shutil
import subprocess
import sys

RAIZ = pathlib.Path(__file__).resolve().parent
REPO = 'felipeechavarria/compositor'
CLON = RAIZ / '.publicar'
MANIFIESTO = RAIZ / 'android' / 'AndroidManifest.xml'
APK = RAIZ / 'android' / 'build' / 'Compositor.apk'
EXTRAS = ['README.md', 'serve.js', 'publicar.py', '.gitignore']


def correr(*cmd, cwd=None, salida=False):
    print('>', ' '.join(str(c) for c in cmd))
    r = subprocess.run([str(c) for c in cmd], cwd=cwd, text=True, capture_output=salida, encoding='utf-8')
    if r.returncode != 0:
        raise SystemExit('Falló: ' + ' '.join(str(c) for c in cmd) + ('\n' + (r.stderr or '') if salida else ''))
    return r.stdout if salida else ''


def existe_release(tag):
    return subprocess.run(['gh', 'release', 'view', tag, '--repo', REPO], capture_output=True).returncode == 0


def esperar_pagina(web, intentos=3):
    """GitHub Pages a veces falla o se queda pegado: vuelve a pedir la publicación hasta ver la versión nueva."""
    import time
    import urllib.request
    url = f'https://{REPO.split("/")[0]}.github.io/{REPO.split("/")[1]}/version.json'
    for intento in range(intentos):
        if intento:
            print('> Reintentando la publicación de la página…')
            subprocess.run(['gh', 'api', f'repos/{REPO}/pages/builds', '-X', 'POST'], capture_output=True)
        for _ in range(36):  # hasta 6 minutos por intento
            time.sleep(10)
            try:
                with urllib.request.urlopen(f'{url}?t={time.time()}', timeout=15) as r:
                    if json.loads(r.read().decode('utf-8')).get('web') == web:
                        print('Página publicada.')
                        return
            except Exception:
                pass
    print('Aviso: la página aún no muestra la versión nueva; revisa https://github.com/' + REPO + '/settings/pages')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    con_apk = '--apk' in sys.argv
    notas = args[0] if args else 'Mejoras'

    ver = json.loads((RAIZ / 'version.json').read_text(encoding='utf-8'))
    ver['web'] += 1

    man = MANIFIESTO.read_text(encoding='utf-8')
    code = int(re.search(r'versionCode="(\d+)"', man).group(1))
    name = re.search(r'versionName="([^"]+)"', man).group(1)
    if con_apk and existe_release('v' + name):
        code += 1
        mayor, menor = name.split('.')[:2]
        name = f'{mayor}.{int(menor) + 1}'
        man = re.sub(r'versionCode="\d+"', f'versionCode="{code}"', man)
        man = re.sub(r'versionName="[^"]+"', f'versionName="{name}"', man)
        MANIFIESTO.write_text(man, encoding='utf-8', newline='\n')
    if con_apk:
        ver['apk']['versionCode'] = code
        ver['apk']['versionName'] = name
        ver['apkMin'] = code  # las mejoras nuevas pueden necesitar este APK

    (RAIZ / 'version.json').write_text(json.dumps(ver, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    sw = RAIZ / 'sw.js'
    sw.write_text(re.sub(r"const CACHE = '[^']+';", f"const CACHE = 'compositor-web-{ver['web']}';",
                         sw.read_text(encoding='utf-8')), encoding='utf-8', newline='\n')

    if con_apk:
        correr('powershell', '-ExecutionPolicy', 'Bypass', '-File', RAIZ / 'android' / 'build.ps1')

    # Copia limpia del proyecto (sin compilados) en el clon del repositorio público
    if not (CLON / '.git').exists():
        correr('gh', 'repo', 'clone', REPO, CLON)
    correr('git', 'pull', '--ff-only', cwd=CLON)
    for h in CLON.iterdir():
        if h.name != '.git':
            shutil.rmtree(h) if h.is_dir() else h.unlink()
    for ruta in ver['archivos'] + ['version.json'] + EXTRAS:
        origen = RAIZ / ruta
        if origen.exists():
            (CLON / ruta).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(origen, CLON / ruta)
    shutil.copytree(RAIZ / 'android', CLON / 'android', ignore=shutil.ignore_patterns('build'))
    shutil.copytree(RAIZ / 'sonidos', CLON / 'sonidos')
    shutil.copytree(RAIZ / 'vendor', CLON / 'vendor')  # detector de notas (se baja al usarlo)  # instrumentos reales (se bajan al elegirlos)
    shutil.copytree(RAIZ / 'herramientas', CLON / 'herramientas', ignore=shutil.ignore_patterns('__pycache__'))
    (CLON / '.nojekyll').write_text('')

    correr('git', 'add', '-A', cwd=CLON)
    if correr('git', 'status', '--porcelain', cwd=CLON, salida=True).strip():
        correr('git', 'commit', '-m', f"Versión web {ver['web']}: {notas}", cwd=CLON)
        correr('git', 'push', cwd=CLON)
        esperar_pagina(ver['web'])

    if con_apk:
        correr('gh', 'release', 'create', 'v' + name, APK, '--repo', REPO, '--latest',
               '--title', f'Compositor {name}', '--notes', notas)

    print(f"\nListo: versión web {ver['web']}" + (f", APK {name}" if con_apk else '') +
          '. La app la descargará la próxima vez que se abra con internet (GitHub tarda 1-2 minutos en publicarla).')


if __name__ == '__main__':
    main()
