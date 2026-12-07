"""Prepara los instrumentos reales del estudio de beats (carpeta sonidos/).

Las grabaciones vienen de tonejs-instruments (Nicholaus Brosowsky, licencia CC BY 3.0):
https://github.com/nbrosowsky/tonejs-instruments
Se baja una nota cada ~3 semitonos (la app afina las demás), se recorta, se pasa a mono y
se comprime para que cada instrumento pese poco en el celular.

Uso:  python Compositor/herramientas/preparar_sonidos.py [carpeta_temporal]
Necesita ffmpeg.
"""
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / 'sonidos'
FUENTE = 'https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/'

# id: (carpeta en el banco, pista, segundos máximos)
INSTRUMENTOS = {
    'bajo-electrico': ('bass-electric', 'bajo', 2.5),
    'contrabajo': ('contrabass', 'bajo', 2.5),
    'piano': ('piano', 'melodia', 3.0),
    'guitarra-acustica': ('guitar-acoustic', 'melodia', 2.5),
    'guitarra-nylon': ('guitar-nylon', 'melodia', 2.5),
    'guitarra-electrica': ('guitar-electric', 'melodia', 2.5),
    'arpa': ('harp', 'melodia', 2.5),
    'violin': ('violin', 'melodia', 3.0),
    'chelo': ('cello', 'melodia', 3.0),
    'flauta': ('flute', 'melodia', 3.0),
    'saxofon': ('saxophone', 'melodia', 3.0),
    'trompeta': ('trumpet', 'melodia', 2.5),
    'xilofono': ('xylophone', 'melodia', 1.5),
    'organo': ('organ', 'melodia', 3.0),
}
RANGO = {'bajo': (34, 61), 'melodia': (58, 97)}  # notas MIDI que usa el estudio
NOMBRES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']


def midi(nombre):
    letra, octava = nombre[:-1], int(nombre[-1])
    return NOMBRES.index(letra) + 12 * (octava + 1)


def notas_disponibles(carpeta):
    r = subprocess.run(['gh', 'api', f'repos/nbrosowsky/tonejs-instruments/contents/samples/{carpeta}',
                        '--jq', '.[].name'], capture_output=True, text=True, check=True)
    out = {}
    for n in r.stdout.split():
        if n.endswith('.mp3') and n[:-4] and n[:-4][-1].isdigit() and n[:-4][:-1] in NOMBRES:
            out[midi(n[:-4])] = n[:-4]
    return out


def elegir(disp, lo, hi):
    """Una nota cada 3 semitonos dentro del rango (la más cercana que exista)."""
    elegidas = set()
    for m in range(lo + 1, hi + 1, 3):
        elegidas.add(min(disp, key=lambda d: (abs(d - m), d)))
    return sorted(elegidas)


def main():
    tmp = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(tempfile.mkdtemp(prefix='sonidos_'))
    tmp.mkdir(parents=True, exist_ok=True)
    if SALIDA.exists():
        shutil.rmtree(SALIDA)
    lista = {}
    for ident, (carpeta, pista, seg) in INSTRUMENTOS.items():
        disp = notas_disponibles(carpeta)
        notas = elegir(disp, *RANGO[pista])
        (SALIDA / ident).mkdir(parents=True)
        for m in notas:
            crudo = tmp / f'{carpeta}_{disp[m]}.mp3'
            if not crudo.exists():
                urllib.request.urlretrieve(FUENTE + f'{carpeta}/{disp[m]}.mp3', crudo)
            destino = SALIDA / ident / f'{m}.mp3'
            # mono, recortado, con desvanecido al final y el pico llevado a -1 dB
            base = f'atrim=0:{seg},afade=t=out:st={seg - 0.4}:d=0.4'
            med = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(crudo), '-af', base + ',volumedetect',
                                  '-ac', '1', '-f', 'null', '-'], capture_output=True, text=True).stderr
            pico = float(med.split('max_volume:')[1].split('dB')[0])
            filtro = f'{base},volume={-1 - pico:.2f}dB'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(crudo), '-af', filtro,
                            '-ac', '1', '-ar', '44100', '-b:a', '80k', str(destino)], check=True)
        lista[ident] = notas
        peso = sum(f.stat().st_size for f in (SALIDA / ident).iterdir()) // 1024
        print(f'{ident}: {len(notas)} notas, {peso} KB')
    (SALIDA / 'lista.json').write_text(json.dumps(lista) + '\n', encoding='utf-8')
    (SALIDA / 'CREDITOS.txt').write_text(
        'Grabaciones de instrumentos: tonejs-instruments, de Nicholaus Brosowsky\n'
        'https://github.com/nbrosowsky/tonejs-instruments\n'
        'Licencia CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).\n'
        'Cambios: recortadas, pasadas a mono, volumen igualado y comprimidas.\n', encoding='utf-8')


if __name__ == '__main__':
    main()
