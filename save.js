// Persistent save system (localStorage) plus export/import to a .json file.
// v1 saves (single dimension) and v2 saves still load; v3 adds mode, inventory, health and hunger.
const Save = {
  KEY: 'cubemeadow_save_v1',

  exists() { try { return !!localStorage.getItem(this.KEY); } catch (e) { return false; } },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return this.valid(data) ? data : null;
    } catch (e) { return null; }
  },

  write(data) {
    try { localStorage.setItem(this.KEY, JSON.stringify(data)); return true; }
    catch (e) { return false; }
  },

  remove() { try { localStorage.removeItem(this.KEY); } catch (e) {} },

  valid(d) {
    if (!d || typeof d.seed !== 'number' || !d.player || typeof d.player.x !== 'number') return false;
    if (d.v === 2 || d.v === 3) return !!d.dims && typeof d.dims === 'object';
    if (d.v === 1) return !!d.edits && typeof d.edits === 'object';
    return false;
  },

  exportFile(data) {
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cubemeadow-save.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },

  importFile(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        try { const d = JSON.parse(r.result); this.valid(d) ? resolve(d) : reject(new Error('Not a valid Cubemeadow save')); }
        catch (e) { reject(new Error('Could not read that file')); }
      };
      r.onerror = () => reject(new Error('Could not read that file'));
      r.readAsText(file);
    });
  },
};
