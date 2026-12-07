// Almacenamiento local (IndexedDB): letra, marcas de tiempo y la pista de audio.
window.DB = (() => {
  let db = null;
  function abrir() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('Sin IndexedDB'));
      const r = indexedDB.open('compositor', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('proyectos', { keyPath: 'id' });
      r.onsuccess = () => { db = r.result; res(db); };
      r.onerror = () => rej(r.error);
    });
  }
  function tx(modo, fn) {
    return new Promise((res, rej) => {
      if (!db) return rej(new Error('Base de datos no disponible'));
      const t = db.transaction('proyectos', modo);
      const req = fn(t.objectStore('proyectos'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  return {
    abrir,
    guardar: p => tx('readwrite', s => s.put(p)),
    obtener: id => tx('readonly', s => s.get(id)),
    listar: () => tx('readonly', s => s.getAll()),
    borrar: id => tx('readwrite', s => s.delete(id))
  };
})();
