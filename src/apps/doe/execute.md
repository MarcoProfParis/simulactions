# Reconstruction — Écran d'accueil `part === 0` (`PlanFactoriel.jsx`)

Ce document reconstruit entièrement le bloc `{part === 0 && (...)}` en se basant sur `PlanFactoriel_copie.jsx`.  
Procéder dans l'ordre : **États → Handlers → Sous-composant → Bloc JSX**.

---

## ÉTAPE 1 — Nouveaux états à ajouter dans `PlanFactorielInner` / `PlanFactoriel`

Ajouter ces états juste après les états existants `[welcomeModal, setWelcomeModal]` et `[showExportPopup, ...]` :

```js
const [showWelcomePopup, setShowWelcomePopup] = useState(false);
const [dataModified, setDataModified] = useState(false);
const [jsonPasteText, setJsonPasteText] = useState('');
const [jsonImportError, setJsonImportError] = useState(null);
const [jsonDragOver, setJsonDragOver] = useState(false);
const [excelImportError, setExcelImportError] = useState(null);
const [excelDragOver, setExcelDragOver] = useState(false);
const [exampleEditData, setExampleEditData] = useState(null);
```

---

## ÉTAPE 2 — Nouveaux handlers à ajouter dans le composant

Ajouter ces fonctions après `validateAndImport` (vers la ligne 1670) :

### 2a. `importFromJsonText`
```js
const importFromJsonText = (text) => {
  setJsonImportError(null);
  try {
    const data = JSON.parse(text);
    const errors = [];
    if (!Array.isArray(data.factors) || data.factors.length < 1) errors.push("'factors' manquant");
    if (!Array.isArray(data.responses) || data.responses.length < 1) errors.push("'responses' manquant");
    if (errors.length > 0) { setJsonImportError(errors.join(' · ')); return; }
    const { factors: f, responses: r, centerPoint: cp, modelDefault: md, matrix: m } = loadExampleData(data);
    setFactors(f); setResponses(r); setCenterPoint(cp); setModelDefault(md);
    setModels([{ id: 1, name: 'Modèle 1', terms: [...md], preset: 'default' }]);
    setActiveModelId(1); setMatrix(m);
    setLoadedExampleId(data.meta?.id || 'import.json');
    setEditMeta({
      id:         data.meta?.id         || '',
      title:      data.meta?.title      || '',
      context:    data.meta?.context    || '',
      difficulty: data.meta?.difficulty || 'débutant',
      real_data:  data.meta?.real_data  ?? false,
      source:     data.meta?.source     || '',
    });
    setWelcomeModal(null); setPart(1);
  } catch (err) {
    setJsonImportError('JSON invalide : ' + err.message);
  }
};
```

### 2b. `importFromExcel`
```js
const importFromExcel = async (file) => {
  setExcelImportError(null);
  if (!window.XLSX) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  const XLSX = window.XLSX;
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });

    // Feuille Facteurs
    const wsFact = wb.Sheets['Facteurs'];
    if (!wsFact) { setExcelImportError("Feuille 'Facteurs' introuvable."); return; }
    const factRows = XLSX.utils.sheet_to_json(wsFact, { header: 1 }).slice(1).filter(r => r[0]);
    const newFactors = factRows.map((r, i) => {
      const isContinuous = String(r[3] || '').toLowerCase() !== 'qualitatif';
      const base = { id: String(r[0]) || 'X' + (i+1), name: String(r[1] || 'Facteur ' + (i+1)), unit: String(r[2] || ''), continuous: isContinuous };
      if (isContinuous) { base.low = { real: Number(r[4]) || 0, coded: -1 }; base.high = { real: Number(r[5]) || 1, coded: 1 }; }
      else { base.low = { label: String(r[4] || ''), coded: -1 }; base.high = { label: String(r[5] || ''), coded: 1 }; }
      return base;
    });

    // Feuille Réponses
    const wsResp = wb.Sheets['Réponses'];
    if (!wsResp) { setExcelImportError("Feuille 'Réponses' introuvable."); return; }
    const respRows = XLSX.utils.sheet_to_json(wsResp, { header: 1 }).slice(1).filter(r => r[0]);
    const newResponses = respRows.map(r => ({ id: String(r[0]), name: String(r[1] || r[0]), unit: String(r[2] || '') }));

    // Feuille Matrice
    const wsMat = wb.Sheets['Matrice'];
    if (!wsMat) { setExcelImportError("Feuille 'Matrice' introuvable."); return; }
    const matRows = XLSX.utils.sheet_to_json(wsMat, { header: 1 });
    const matHeader = (matRows[0] || []).map(h => String(h));
    const factCols = newFactors.map(f => matHeader.indexOf(f.id + '_niveau'));
    const respCols = newResponses.map(r => matHeader.indexOf(r.id));
    const newMatrix = matRows.slice(1).filter(r => r.length > 1).map((r, i) => {
      const coded = {}, real = {};
      newFactors.forEach((f, fi) => {
        const c = Number(r[factCols[fi]]) || -1;
        coded[f.id] = c;
        if (f.continuous) real[f.id] = c === -1 ? f.low.real : c === 1 ? f.high.real : +((f.low.real + f.high.real) / 2).toFixed(3);
        else real[f.id] = c === -1 ? (f.low.label || '−1') : (f.high.label || '+1');
      });
      const responses = {};
      newResponses.forEach((resp, ri) => {
        const v = r[respCols[ri]];
        responses[resp.id] = (v !== undefined && v !== '') ? Number(v) : '';
      });
      return { id: i + 1, coded, real, center: Object.values(coded).every(v => v === 0), responses };
    });

    // Feuille Métadonnées (optionnelle)
    let meta = { id: '', title: '', context: '', difficulty: 'débutant', real_data: false, source: '' };
    if (wb.Sheets['Métadonnées']) {
      XLSX.utils.sheet_to_json(wb.Sheets['Métadonnées'], { header: 1 }).slice(1).forEach(r => {
        if (r[0] === 'Titre') meta.title = String(r[1] || '');
        if (r[0] === 'ID') meta.id = String(r[1] || '');
        if (r[0] === 'Contexte') meta.context = String(r[1] || '');
        if (r[0] === 'Difficulté') meta.difficulty = String(r[1] || 'débutant');
        if (r[0] === 'Données réelles') meta.real_data = String(r[1]).toLowerCase() === 'oui';
        if (r[0] === 'Source') meta.source = String(r[1] || '');
      });
    }

    const def = computeDefaultModel(newFactors);
    setFactors(newFactors); setResponses(newResponses);
    setCenterPoint({ present: newMatrix.some(r => r.center), replicates: 1 });
    setModelDefault(def);
    setModels([{ id: 1, name: 'Modèle 1', terms: [...def], preset: 'default' }]);
    setActiveModelId(1); setMatrix(newMatrix); setEditMeta(meta);
    setLoadedExampleId(null); setWelcomeModal(null); setPart(1);
  } catch (e) {
    setExcelImportError('Erreur de lecture : ' + e.message);
  }
};
```

---

## ÉTAPE 3 — Ajouter le sous-composant `ExcelImportModal`

Ajouter ce sous-composant **avant** la fonction `PlanFactoriel` (ou `PlanFactorielInner`), en dehors du composant principal :

```jsx
function ExcelImportModal({ onClose, excelDragOver, setExcelDragOver, importFromExcel, excelImportError, setExcelImportError }) {
  const [xlsTab, setXlsTab] = React.useState('info');
  const TABS = [
    { id: 'info',     label: '① Info' },
    { id: 'meta',     label: '② Métadonnées' },
    { id: 'facteurs', label: '③ Facteurs' },
    { id: 'reponses', label: '④ Réponses' },
    { id: 'matrice',  label: '⑤ Matrice' },
  ];

  const downloadTemplate = async () => {
    if (!window.XLSX) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
        s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      });
    }
    const XLSX = window.XLSX;
    const wsInfo = XLSX.utils.aoa_to_sheet([
      ["MODÈLE DE FICHIER — Plan d'expériences BTS Métiers de la Chimie"],
      [], ['Ce fichier contient 4 feuilles à remplir :'],
      ["• Métadonnées : titre, contexte, difficulté de l'exemple"],
      ['• Facteurs    : liste des facteurs avec leurs niveaux réels'],
      ['• Réponses    : liste des grandeurs mesurées'],
      ['• Matrice     : plan avec les niveaux codés (-1, 0, +1) et les mesures'],
      [], ['RÈGLES IMPORTANTES :'],
      ['• Colonne "ID" : utiliser X1, X2, X3… pour les facteurs et Y1, Y2… pour les réponses'],
      ["• Matrice : n'utiliser que -1, 0 ou +1 dans les colonnes Xi_niveau"],
      ['• Les valeurs réelles sont dans la feuille Facteurs (Niveau bas / Niveau haut)'],
      ['• Ne pas modifier les noms de feuilles ni les en-têtes de colonnes'],
    ]);
    wsInfo['!cols'] = [{ wch: 80 }];
    const wsMeta = XLSX.utils.aoa_to_sheet([
      ['Champ', 'Valeur', 'Description'],
      ['Titre', "Mon plan d'expériences", "Nom de l'expérience"],
      ['ID', 'mon_plan', 'Identifiant court (sans espaces)'],
      ['Contexte', '2 facteurs · Rendement', 'Description courte'],
      ['Difficulté', 'débutant', 'débutant / intermédiaire / avancé'],
      ['Données réelles', 'Non', 'Oui ou Non'],
      ['Source', '', 'Référence bibliographique (optionnel)'],
    ]);
    wsMeta['!cols'] = [{ wch: 16 }, { wch: 28 }, { wch: 36 }];
    const wsFact = XLSX.utils.aoa_to_sheet([
      ['ID', 'Nom', 'Unité', 'Type', 'Niveau bas (-1)', 'Niveau haut (+1)'],
      ['X1', 'Température', '°C', 'Continu', 50, 80],
      ['X2', 'Durée', 'min', 'Continu', 25, 65],
      ['X3', 'Nature résine', '', 'Qualitatif', 'Résine A', 'Résine B'],
    ]);
    wsFact['!cols'] = [{ wch: 6 }, { wch: 18 }, { wch: 8 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
    const wsResp = XLSX.utils.aoa_to_sheet([
      ['ID', 'Nom', 'Unité'],
      ['Y1', 'Rigidité', 'MPa'],
      ['Y2', 'Résistance aux chocs', 'kJ/m²'],
    ]);
    wsResp['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 10 }];
    const wsMat = XLSX.utils.aoa_to_sheet([
      ['Essai', 'X1_niveau', 'X2_niveau', 'X3_niveau', 'Y1', 'Y2'],
      [1, -1, -1, -1, '', ''], [2, 1, -1, -1, '', ''], [3, -1, 1, -1, '', ''],
      [4, 1, 1, -1, '', ''], [5, -1, -1, 1, '', ''], [6, 1, -1, 1, '', ''],
      [7, -1, 1, 1, '', ''], [8, 1, 1, 1, '', ''],
    ]);
    wsMat['!cols'] = [{ wch: 7 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 8 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsInfo, 'Info');
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Métadonnées');
    XLSX.utils.book_append_sheet(wb, wsFact, 'Facteurs');
    XLSX.utils.book_append_sheet(wb, wsResp, 'Réponses');
    XLSX.utils.book_append_sheet(wb, wsMat, 'Matrice');
    XLSX.writeFile(wb, 'modele_plan.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white dark:bg-gray-950 border-b border-gray-100 dark:border-gray-800 px-6 py-4 flex items-center justify-between z-10">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Importer depuis Excel / CSV</h2>
          <button onClick={onClose} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
            <XMarkIcon className="size-5" />
          </button>
        </div>
        <div className="px-6 py-5 flex flex-col gap-4">
          {/* Zone drag & drop */}
          <div
            onDragOver={e => { e.preventDefault(); setExcelDragOver(true); }}
            onDragLeave={() => setExcelDragOver(false)}
            onDrop={e => { e.preventDefault(); setExcelDragOver(false); const f = e.dataTransfer.files[0]; if (f) importFromExcel(f); }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${excelDragOver ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">Glissez votre fichier ici</p>
            <p className="text-xs text-gray-400 mb-3">.xlsx · .xls · .csv acceptés</p>
            <label className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-400 transition-colors cursor-pointer">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-4">
                <path d="M9.25 13.25a.75.75 0 001.5 0V4.636l2.955 3.129a.75.75 0 001.09-1.03l-4.25-4.5a.75.75 0 00-1.09 0l-4.25 4.5a.75.75 0 101.09 1.03L9.25 4.636v8.614z"/>
                <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z"/>
              </svg>
              Parcourir…
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden"
                onChange={e => { const f = e.target.files[0]; if (f) importFromExcel(f); e.target.value = ''; }} />
            </label>
          </div>
          {/* Erreur */}
          {excelImportError && (
            <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 px-3 py-2">
              <p className="text-xs font-medium text-red-600 dark:text-red-400 mb-0.5">Erreur d'import</p>
              <p className="text-xs text-red-500 dark:text-red-400">{excelImportError}</p>
            </div>
          )}
          {/* Onglets format */}
          <div className="rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="border-b border-gray-200 dark:border-gray-700 px-3 pt-3 pb-0">
              <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-2">
                Structure du fichier Excel — <span className="text-amber-600 dark:text-amber-400">5 feuilles</span>
              </p>
              <div className="flex gap-1 flex-wrap">
                {TABS.map(t => (
                  <button key={t.id} onClick={() => setXlsTab(t.id)}
                    className={`px-2.5 py-1.5 text-[10px] font-medium rounded-t-lg border border-b-0 transition-colors ${xlsTab === t.id ? 'bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-700 text-amber-600 dark:text-amber-400' : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            {xlsTab === 'info' && (
              <div className="p-3 space-y-2 text-[11px]">
                <p className="font-semibold text-gray-700 dark:text-gray-200">Le fichier Excel doit contenir 5 feuilles dans cet ordre :</p>
                <div className="space-y-1.5">
                  {[
                    ['amber','① Info',"Mode d'emploi (non lue à l'import)"],
                    ['indigo','② Métadonnées','Titre, contexte, difficulté, source'],
                    ['emerald','③ Facteurs','ID (X1…), Nom, Unité, Type, Niveaux bas/haut'],
                    ['violet','④ Réponses','ID (Y1…), Nom, Unité'],
                    ['sky','⑤ Matrice','Essai | X1_niveau … | Y1 … (valeurs −1/0/+1 et mesures)'],
                  ].map(([c, label, desc]) => (
                    <div key={label} className="flex items-start gap-2">
                      <span className={`shrink-0 text-[10px] font-semibold text-${c}-600 dark:text-${c}-400 bg-${c}-50 dark:bg-${c}-900/30 rounded px-1.5 py-0.5 w-28 text-center`}>{label}</span>
                      <span className="text-gray-500 dark:text-gray-400">{desc}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-gray-400 pt-1 border-t border-gray-200 dark:border-gray-700">
                  Seules les feuilles Facteurs, Réponses et Matrice sont obligatoires.
                </p>
              </div>
            )}
            {xlsTab === 'meta' && (
              <div className="p-3">
                <p className="text-[10px] text-gray-400 mb-2">Feuille optionnelle.</p>
                <table className="text-[10px] font-mono border-collapse w-full">
                  <thead><tr className="bg-gray-200 dark:bg-gray-700">{["Champ","Valeur","Description"].map(h => <th key={h} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left text-gray-600 dark:text-gray-300 font-semibold">{h}</th>)}</tr></thead>
                  <tbody>{[["Titre","Mon expérience","Nom affiché"],["ID","mon_plan","Identifiant court"],["Contexte","2 facteurs · Rendement","Description"],["Difficulté","débutant","débutant / intermédiaire / avancé"],["Données réelles","Non","Oui ou Non"],["Source","","Référence"]].map((row,i) => (<tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>{row.map((cell,j) => <td key={j} className="border border-gray-200 dark:border-gray-700 px-1.5 py-1 text-gray-600 dark:text-gray-300">{cell}</td>)}</tr>))}</tbody>
                </table>
              </div>
            )}
            {xlsTab === 'facteurs' && (
              <div className="p-3">
                <p className="text-[10px] text-gray-400 mb-2">Une ligne par facteur. <strong className="text-gray-500">ID obligatoire</strong> : X1, X2…</p>
                <table className="text-[10px] font-mono border-collapse w-full">
                  <thead><tr className="bg-gray-200 dark:bg-gray-700">{["ID","Nom","Unité","Type","Niveau bas (−1)","Niveau haut (+1)"].map(h => <th key={h} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left text-gray-600 dark:text-gray-300 font-semibold">{h}</th>)}</tr></thead>
                  <tbody>{[["X1","Température","°C","Continu","50","80"],["X2","Durée","min","Continu","25","65"],["X3","Nature résine","","Qualitatif","Résine A","Résine B"]].map((row,i) => (<tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>{row.map((cell,j) => <td key={j} className="border border-gray-200 dark:border-gray-700 px-1.5 py-1 text-gray-600 dark:text-gray-300">{cell}</td>)}</tr>))}</tbody>
                </table>
              </div>
            )}
            {xlsTab === 'reponses' && (
              <div className="p-3">
                <p className="text-[10px] text-gray-400 mb-2">Une ligne par réponse. <strong className="text-gray-500">ID obligatoire</strong> : Y1, Y2…</p>
                <table className="text-[10px] font-mono border-collapse w-full">
                  <thead><tr className="bg-gray-200 dark:bg-gray-700">{["ID","Nom","Unité"].map(h => <th key={h} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left text-gray-600 dark:text-gray-300 font-semibold">{h}</th>)}</tr></thead>
                  <tbody>{[["Y1","Rigidité","MPa"],["Y2","Résistance aux chocs","kJ/m²"]].map((row,i) => (<tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>{row.map((cell,j) => <td key={j} className="border border-gray-200 dark:border-gray-700 px-1.5 py-1 text-gray-600 dark:text-gray-300">{cell}</td>)}</tr>))}</tbody>
                </table>
              </div>
            )}
            {xlsTab === 'matrice' && (
              <div className="p-3">
                <p className="text-[10px] text-gray-400 mb-2">
                  En-têtes : <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">Essai</code> puis <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded mx-1">X1_niveau</code>… puis <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">Y1</code>… Valeurs −1, 0 ou +1 uniquement.
                </p>
                <table className="text-[10px] font-mono border-collapse w-full">
                  <thead><tr className="bg-gray-200 dark:bg-gray-700">{["Essai","X1_niveau","X2_niveau","Y1","Y2"].map(h => (<th key={h} className={`border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left font-semibold ${h.endsWith('_niveau') ? 'text-indigo-600 dark:text-indigo-400' : h.startsWith('Y') ? 'text-amber-600 dark:text-amber-400' : 'text-gray-600 dark:text-gray-300'}`}>{h}</th>))}</tr></thead>
                  <tbody>{[[1,-1,-1,"",""],[2,1,-1,"68.2",""],[3,-1,1,"",""],[4,1,1,"71.5",""]].map((row,i) => (<tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>{row.map((cell,j) => <td key={j} className={`border border-gray-200 dark:border-gray-700 px-1.5 py-1 ${cell===""?"text-gray-300":"text-gray-600 dark:text-gray-300"}`}>{cell}</td>)}</tr>))}</tbody>
                </table>
              </div>
            )}
          </div>
          {/* Boutons */}
          <div className="flex gap-2 mt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Fermer</button>
            <button onClick={downloadTemplate} className="flex-1 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-400 transition-colors">↓ Télécharger le modèle .xlsx</button>
          </div>
        </div>
      </div>
    </div>
  );
}
```

---

## ÉTAPE 4 — Remplacer le bloc `{part === 0 && (...)}` entier

Localiser le bloc actuel (autour de la ligne 2151) :

```jsx
{part === 0 && (
  <div className="min-h-[70vh] flex flex-col">
    ...
  </div>
)}
```

Le remplacer intégralement par :

```jsx
{/* ══════════════════════════════════════════════════════ ÉCRAN D'ACCUEIL */}
{part === 0 && (
  <div className="min-h-[80vh] flex flex-col">
    {/* En-tête */}
    <div className="text-center mb-8 mt-4">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">Plans d'expériences</h1>
      <p className="text-sm text-gray-500 dark:text-gray-400">BTS Métiers de la Chimie — Choisissez comment démarrer</p>
    </div>

    {/* Grille de cartes */}
    <div className="flex flex-col gap-6">

      {/* Actions principales */}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3">Créer ou importer</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Nouveau plan */}
          <button onClick={() => setWelcomeModal('new')}
            className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-900/20 p-6 hover:border-indigo-500 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-all text-center group">
            <div className="size-12 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center group-hover:bg-indigo-200 dark:group-hover:bg-indigo-900/70 transition-colors">
              <PlusIcon className="size-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">Nouveau plan</p>
              <p className="text-xs text-indigo-500 dark:text-indigo-400 mt-0.5">Définir les facteurs</p>
            </div>
          </button>

          {/* Importer JSON */}
          <button onClick={() => { setJsonPasteText(''); setJsonImportError(null); setWelcomeModal('json'); }}
            className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 p-6 hover:border-emerald-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-all text-center group">
            <div className="size-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center group-hover:bg-emerald-200 dark:group-hover:bg-emerald-900/70 transition-colors">
              <BookOpenIcon className="size-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Importer JSON</p>
              <p className="text-xs text-emerald-500 dark:text-emerald-400 mt-0.5">Fichier ou coller le texte</p>
            </div>
          </button>

          {/* Importer Excel / CSV */}
          <button onClick={() => setWelcomeModal('excel')}
            className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-6 hover:border-amber-500 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all text-center group">
            <div className="size-12 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center group-hover:bg-amber-200 dark:group-hover:bg-amber-900/70 transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-6 text-amber-600 dark:text-amber-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">Importer Excel / CSV</p>
              <p className="text-xs text-amber-500 dark:text-amber-400 mt-0.5">Excel, CSV ou modèle</p>
            </div>
          </button>
        </div>
      </div>

      {/* Exemples par difficulté */}
      {["débutant", "intermédiaire", "avancé"].map(diff => {
        const diffExs = [...EXAMPLE_FILES, ...importedExamples].filter(e => e.difficulty === diff);
        if (diffExs.length === 0) return null;
        const diffColors = {
          "débutant": "text-emerald-600 dark:text-emerald-400",
          "intermédiaire": "text-amber-600 dark:text-amber-400",
          "avancé": "text-rose-600 dark:text-rose-400",
        };
        const diffBg = {
          "débutant": "border-emerald-200 dark:border-emerald-800 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20",
          "intermédiaire": "border-amber-200 dark:border-amber-800 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20",
          "avancé": "border-rose-200 dark:border-rose-800 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20",
        };
        return (
          <div key={diff}>
            <p className={`text-[11px] font-semibold uppercase tracking-widest mb-3 ${diffColors[diff]}`}>
              {diff === "débutant" ? "● " : diff === "intermédiaire" ? "●● " : "●●● "}{diff}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {diffExs.map(ex => (
                <button key={ex.file} onClick={async () => {
                  try {
                    const data = ex._data ? ex._data : await fetch(ex.url).then(r => r.json());
                    setExampleEditData({ ex, data,
                      title: data.meta?.title || ex.title,
                      context: data.meta?.context || ex.context,
                      difficulty: data.meta?.difficulty || ex.difficulty,
                    });
                    setWelcomeModal('example');
                  } catch(e) { console.error(e); }
                }}
                  className={`flex flex-col items-start gap-2 rounded-xl border bg-white dark:bg-gray-900 p-4 transition-all text-left ${diffBg[diff]}`}>
                  <div className="flex items-start justify-between w-full gap-2">
                    <p className="text-xs font-semibold text-gray-900 dark:text-white leading-tight">{ex.title}</p>
                    {ex.real_data && (
                      <span className="shrink-0 text-[9px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 rounded-full px-1.5 py-0.5">réel</span>
                    )}
                    {ex.imported && (
                      <span className="shrink-0 text-[9px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 rounded-full px-1.5 py-0.5">importé</span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">{ex.context}</p>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>

    {/* ── MODALS ── */}

    {/* Modal Nouveau plan */}
    {welcomeModal === 'new' && (
      <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={() => setWelcomeModal(null)}>
        <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Nouveau plan d'expériences</h2>
            <button onClick={() => setWelcomeModal(null)} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
              <XMarkIcon className="size-5" />
            </button>
          </div>
          <div className="space-y-4 mb-5">
            <div className="rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">Informations (optionnelles)</p>
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Titre de l'expérience</label>
                <input value={newMeta.title} onChange={e => setNewMeta({...newMeta, title: e.target.value})}
                  placeholder="ex : Optimisation résine X"
                  className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Contexte</label>
                <input value={newMeta.context} onChange={e => setNewMeta({...newMeta, context: e.target.value})}
                  placeholder="ex : Étude rigidité selon T et P"
                  className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Difficulté</label>
                <div className="flex gap-2">
                  {['débutant','intermédiaire','avancé'].map(d => (
                    <button key={d} onClick={() => setNewMeta({...newMeta, difficulty: d})}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${newMeta.difficulty === d ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-indigo-300 dark:hover:border-indigo-600'}`}>
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">
                Nombre de facteurs
                {newNbFactors > 6 && <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-semibold">{newNbFactors}</span>}
              </label>
              <div className="flex gap-1.5 flex-wrap">
                {[1,2,3,4,5,6].map(n => (
                  <button key={n} onClick={() => setNewNbFactors(n)}
                    className={`size-9 rounded-lg border text-sm font-semibold transition-colors ${newNbFactors === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20'}`}>
                    {n}
                  </button>
                ))}
                <button onClick={() => setNewNbFactors(n => Math.min(n + 1, 12))}
                  className="px-3 h-9 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-500 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors">+</button>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">
                → {Math.pow(2, Math.min(newNbFactors, 10)).toLocaleString()} essais minimum (plan 2<sup>{newNbFactors}</sup>)
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">
                Nombre de réponses
                {newNbResponses > 4 && <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-semibold">{newNbResponses}</span>}
              </label>
              <div className="flex gap-1.5 flex-wrap">
                {[1,2,3,4].map(n => (
                  <button key={n} onClick={() => setNewNbResponses(n)}
                    className={`size-9 rounded-lg border text-sm font-semibold transition-colors ${newNbResponses === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20'}`}>
                    {n}
                  </button>
                ))}
                <button onClick={() => setNewNbResponses(n => Math.min(n + 1, 8))}
                  className="px-3 h-9 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-500 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors">+</button>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setWelcomeModal(null)}
              className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Annuler</button>
            <button onClick={() => createNewPlan(newNbFactors, newNbResponses, newMeta)}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors">Créer →</button>
          </div>
        </div>
      </div>
    )}

    {/* Modal Import JSON */}
    {welcomeModal === 'json' && (
      <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={() => setWelcomeModal(null)}>
        <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Importer un fichier JSON</h2>
            <button onClick={() => setWelcomeModal(null)} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
              <XMarkIcon className="size-5" />
            </button>
          </div>
          {/* Zone drag & drop fichier */}
          <div
            onDragOver={e => { e.preventDefault(); setJsonDragOver(true); }}
            onDragLeave={() => setJsonDragOver(false)}
            onDrop={e => { e.preventDefault(); setJsonDragOver(false); const f = e.dataTransfer.files[0]; if (f) { const reader = new FileReader(); reader.onload = ev => importFromJsonText(ev.target.result); reader.readAsText(f); } }}
            className={`rounded-xl border-2 border-dashed p-4 text-center mb-4 transition-colors ${jsonDragOver ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Glissez un fichier .json ici ou</p>
            <label className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-400 transition-colors cursor-pointer">
              Parcourir…
              <input type="file" accept=".json" className="hidden"
                onChange={e => { const f = e.target.files[0]; if (f) { const reader = new FileReader(); reader.onload = ev => importFromJsonText(ev.target.result); reader.readAsText(f); } e.target.value = ''; }} />
            </label>
          </div>
          {/* Coller du texte JSON */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">Ou coller le contenu JSON</label>
            <textarea
              value={jsonPasteText}
              onChange={e => setJsonPasteText(e.target.value)}
              placeholder={'{\n  "factors": [...],\n  "responses": [...],\n  "runs": [...]\n}'}
              rows={5}
              className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 px-3 py-2 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
          </div>
          {jsonImportError && (
            <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 px-3 py-2 mb-4">
              <p className="text-xs font-medium text-red-600 dark:text-red-400 mb-0.5">Erreur</p>
              <p className="text-xs text-red-500 dark:text-red-400">{jsonImportError}</p>
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={() => setWelcomeModal(null)}
              className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Annuler</button>
            <button onClick={() => jsonPasteText.trim() && importFromJsonText(jsonPasteText)}
              disabled={!jsonPasteText.trim()}
              className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              Importer →
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Modal Import Excel */}
    {welcomeModal === 'excel' && (
      <ExcelImportModal
        onClose={() => setWelcomeModal(null)}
        excelDragOver={excelDragOver}
        setExcelDragOver={setExcelDragOver}
        importFromExcel={importFromExcel}
        excelImportError={excelImportError}
        setExcelImportError={setExcelImportError}
      />
    )}

    {/* Modal prévisualisation exemple */}
    {welcomeModal === 'example' && exampleEditData && (
      <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={() => setWelcomeModal(null)}>
        <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Charger l'exemple</h2>
            <button onClick={() => setWelcomeModal(null)} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
              <XMarkIcon className="size-5" />
            </button>
          </div>
          <p className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{exampleEditData.title}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">{exampleEditData.context}</p>
          <div className="flex gap-2">
            <button onClick={() => setWelcomeModal(null)}
              className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Annuler</button>
            <button onClick={() => { loadExample(exampleEditData.ex); setWelcomeModal(null); }}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors">Charger →</button>
          </div>
        </div>
      </div>
    )}

  </div>
)}
```

---

## Résumé des changements

| Étape | Action |
|---|---|
| 1 | Ajouter 8 nouveaux `useState` dans le composant |
| 2a | Ajouter handler `importFromJsonText` |
| 2b | Ajouter handler `importFromExcel` |
| 3 | Ajouter sous-composant `ExcelImportModal` avant le composant principal |
| 4 | Remplacer tout le bloc `{part === 0 && ...}` |

> **Note :** Le `<Dialog>` sidebar (ancienne barre latérale) peut être supprimé ou conservé — il n'est plus utilisé depuis `part === 0` avec cette nouvelle architecture.
