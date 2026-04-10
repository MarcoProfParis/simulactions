# Diff entre fichiers

```diff
--- PlanFactoriel.jsx
+++ PlanFactoriel copie.jsx
@@ -18,6 +18,10 @@
   BookOpenIcon,
 } from "@heroicons/react/24/outline";
 import { CheckIcon } from "@heroicons/react/24/solid";
+import { HelpProvider, HelpButton } from "./HelpDrawer";
+import Surface3D from "./Surface3D";
+import EffetsPanel from "./EffetsPanel";
+import { CompactProvider, useCompact } from "./CompactContext";
 
 // ─── utilitaires ──────────────────────────────────────────────────────────────
 
@@ -377,6 +381,41 @@
   if (!isFinite(t)) return 1;
   const x = df / (df + t * t);
   return incompleteBeta(x, df / 2, 0.5);
+}
+
+// Table du quantile de Student t(α=0.025, df) — seuil bilatéral 5%
+function tCritical(df) {
+  const table = {
+    1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571,
+    6: 2.447,  7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228,
+    15: 2.131, 20: 2.086, 30: 2.042, 60: 2.000,
+  };
+  if (table[df]) return table[df];
+  if (df > 60)   return 1.96 + 0.5 / Math.sqrt(df);
+  const keys = Object.keys(table).map(Number).sort((a,b)=>a-b);
+  for (let i = 0; i < keys.length - 1; i++) {
+    if (df >= keys[i] && df <= keys[i+1]) {
+      const frac = (df - keys[i]) / (keys[i+1] - keys[i]);
+      return table[keys[i]] + frac * (table[keys[i+1]] - table[keys[i]]);
+    }
+  }
+  return 1.96;
+}
+
+// Approximation du quantile de la loi normale standard (algorithme Beasley-Springer-Moro)
+function normalQuantile(p) {
+  if (p <= 0) return -4;
+  if (p >= 1) return  4;
+  if (p === 0.5) return 0;
+  const a = [2.515517, 0.802853, 0.010328];
+  const b = [1.432788, 0.189269, 0.001308];
+  const t = p < 0.5
+    ? Math.sqrt(-2 * Math.log(p))
+    : Math.sqrt(-2 * Math.log(1 - p));
+  const num   = a[0] + a[1]*t + a[2]*t*t;
+  const denom = 1 + b[0]*t + b[1]*t*t + b[2]*t*t*t;
+  const z = t - num / denom;
+  return p < 0.5 ? -z : z;
 }
 
 function incompleteBeta(x, a, b) {
@@ -941,7 +980,7 @@
   const onMouseUp = () => { dragging.current = false; };
 
   return (
-    <div className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
+    <div className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
       <div className="flex items-center gap-2 mb-4">
         <span className={`size-2.5 rounded-full ${col.dot}`} />
         <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{model.name} — Surface de réponse 3D</h3>
@@ -1144,68 +1183,324 @@
 
 
 
-function ResidualPlot({ yHat, residuals, color }) {
+function ResidualPlot({ yHat, residuals, MSE, globalIndices, allValidRows, onExclude, onReinclude, excludedGlobalIndices, minRequired, color }) {
   const [hovered, setHovered] = React.useState(null);
+  const [clicked, setClicked] = React.useState(null);
+
   if (!yHat || yHat.length === 0) return null;
-  const W = 480, H = 220, PAD = 40;
+
+  const W = 560, H = 320;
+  const PAD = { l: 52, r: 24, t: 24, b: 44 };
+  const PW = W - PAD.l - PAD.r, PH = H - PAD.t - PAD.b;
+
   const minX = Math.min(...yHat), maxX = Math.max(...yHat);
-  const minY = Math.min(...residuals), maxY = Math.max(...residuals);
-  const rangeX = maxX - minX || 1, rangeY = Math.max(Math.abs(minY), Math.abs(maxY)) * 2 || 1;
-  const cx = (v) => PAD + (v - minX) / rangeX * (W - 2 * PAD);
-  const cy = (v) => H / 2 - v / (rangeY / 2) * (H / 2 - PAD);
+  const rangeX = maxX - minX || 1;
+  const absMaxY = Math.max(...residuals.map(Math.abs), 1e-10) * 1.25;
+  const cx = (v) => PAD.l + (v - minX) / rangeX * PW;
+  const cy = (v) => PAD.t + PH / 2 - (v / absMaxY) * (PH / 2);
   const dotColor = color === "bg-indigo-500" ? "#6366f1" : color === "bg-emerald-500" ? "#10b981" : "#f59e0b";
+  const s = MSE > 0 ? Math.sqrt(MSE) : 1;
+
+  // Graduation axe Y
+  const nTicks = 4;
+  const tickStep = absMaxY / nTicks;
+  const yTicks = [];
+  for (let i = -nTicks; i <= nTicks; i++) yTicks.push(i * tickStep);
+
+  // Graduation axe X
+  const xTicks = 5;
+  const xTickStep = rangeX / (xTicks - 1);
+  const xTickVals = Array.from({ length: xTicks }, (_, i) => minX + i * xTickStep);
+
 
   return (
-    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 220, overflow: "visible" }}>
-      {/* Ligne zéro */}
-      <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} stroke="#e5e7eb" strokeWidth="1" />
-      {/* Axe Y */}
-      <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} stroke="#e5e7eb" strokeWidth="1" />
-      {/* Zéro label */}
-      <text x={PAD - 6} y={H / 2 + 4} textAnchor="end" fontSize="10" fill="#9ca3af">0</text>
+    <div style={{ position: "relative" }}>
+      {/* Overlay HTML pour les popups cliqués — z-index au-dessus du SVG */}
+      {clicked !== null && (() => {
+        const i = clicked;
+        const x = yHat[i];
+        const normed = Math.abs(residuals[i]) / s;
+        const gIdx = globalIndices ? globalIndices[i] : i;
+        const canExclude = (allValidRows ? allValidRows.length - (excludedGlobalIndices?.size || 0) - 1 : 999) >= (minRequired || 2);
+        // Position : en % du container
+        const pxRatio = (PAD.l + (x - minX) / rangeX * PW) / W;
+        const pyRatio = (PAD.t + PH / 2 - (residuals[i] / absMaxY) * (PH / 2)) / H;
+        const left = pxRatio > 0.6 ? "auto" : `${(pxRatio * 100 + 3).toFixed(1)}%`;
+        const right = pxRatio > 0.6 ? `${((1 - pxRatio) * 100 + 3).toFixed(1)}%` : "auto";
+        const top = pyRatio > 0.6 ? "auto" : `${(pyRatio * 100 + 2).toFixed(1)}%`;
+        const bottom = pyRatio > 0.6 ? `${((1 - pyRatio) * 100 + 2).toFixed(1)}%` : "auto";
+        return (
+          <div style={{ position:"absolute", left, right, top, bottom, zIndex:200, minWidth:180 }}
+            onClick={e => e.stopPropagation()}>
+            <div style={{ background:"white", border:"1.5px solid #6366f1", borderRadius:10, boxShadow:"0 6px 24px rgba(0,0,0,0.22)", padding:"10px 12px", fontSize:11 }}>
+              <div style={{ fontWeight:700, color:"#1e293b", marginBottom:5 }}>Point {i + 1}</div>
+              <div style={{ fontFamily:"monospace", color:"#475569", marginBottom:3, fontSize:10 }}>
+                Y = {allValidRows?.[i]?.y?.toFixed(3) ?? "—"}
+              </div>
+              <div style={{ fontFamily:"monospace", color:"#475569", marginBottom:3, fontSize:10 }}>
+                Ŷ = {x.toFixed(3)}
+              </div>
+              <div style={{ fontFamily:"monospace", color: residuals[i] >= 0 ? "#059669" : "#dc2626", marginBottom:6, fontSize:10 }}>
+                r = {residuals[i] >= 0 ? "+" : ""}{residuals[i].toFixed(3)} (normé : {normed.toFixed(2)})
+              </div>
+              {canExclude ? (
+                <button
+                  style={{ width:"100%", fontSize:10, padding:"3px 8px", background:"#fee2e2", color:"#dc2626", border:"1px solid #fca5a5", borderRadius:6, cursor:"pointer", fontWeight:700 }}
+                  onClick={(e) => { e.stopPropagation(); onExclude && onExclude(gIdx); setClicked(null); setHovered(null); }}>
+                  ✕ Exclure ce point
+                </button>
+              ) : (
+                <div style={{ fontSize:9, color:"#f59e0b", textAlign:"center" }}>Pas assez de points restants</div>
+              )}
+            </div>
+          </div>
+        );
+      })()}
+      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ overflow: "visible" }}
+        onClick={() => { if (clicked !== null) setClicked(null); }}>
+
+        {/* Grille horizontale */}
+        {yTicks.map((v, i) => (
+          <line key={i} x1={PAD.l} y1={cy(v)} x2={PAD.l + PW} y2={cy(v)}
+            stroke={v === 0 ? "#94a3b8" : "#f1f5f9"} strokeWidth={v === 0 ? 1.5 : 1}
+            strokeDasharray={v === 0 ? "none" : "4 3"} />
+        ))}
+
+        {/* Axe X et Y */}
+        <line x1={PAD.l} y1={PAD.t} x2={PAD.l} y2={PAD.t + PH} stroke="#e2e8f0" strokeWidth="1" />
+        <line x1={PAD.l} y1={PAD.t + PH} x2={PAD.l + PW} y2={PAD.t + PH} stroke="#e2e8f0" strokeWidth="1" />
+
+        {/* Ticks Y */}
+        {yTicks.filter((_, i) => i % 2 === 0).map((v, i) => (
+          <text key={i} x={PAD.l - 6} y={cy(v) + 3.5} textAnchor="end" fontSize="9" fill="#94a3b8" fontFamily="monospace">
+            {v.toFixed(v === 0 ? 0 : 2)}
+          </text>
+        ))}
+
+        {/* Ticks X */}
+        {xTickVals.map((v, i) => (
+          <text key={i} x={cx(v)} y={PAD.t + PH + 14} textAnchor="middle" fontSize="9" fill="#94a3b8" fontFamily="monospace">
+            {v.toFixed(2)}
+          </text>
+        ))}
+
+        {/* Labels axes */}
+        <text x={PAD.l + PW / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="#94a3b8">Ŷ (valeur prédite)</text>
+        <text x={10} y={PAD.t + PH / 2} textAnchor="middle" fontSize="11" fill="#94a3b8" transform={`rotate(-90, 10, ${PAD.t + PH / 2})`}>Résidu</text>
+
+        {/* Points */}
+        {yHat.map((x, i) => {
+          const px = cx(x), py = cy(residuals[i]);
+          const isHov = hovered === i;
+          const isClick = clicked === i;
+          const normed = Math.abs(residuals[i]) / s;
+          const isLarge = normed > 2;
+          const gIdx = globalIndices ? globalIndices[i] : i;
+          const canExclude = (allValidRows ? allValidRows.length - (excludedGlobalIndices?.size || 0) - 1 : 999) >= (minRequired || 2);
+
+          return (
+            <g key={i}
+              onMouseEnter={() => setHovered(i)}
+              onMouseLeave={() => setHovered(null)}
+              onClick={(e) => { e.stopPropagation(); setClicked(clicked === i ? null : i); }}
+              style={{ cursor: "pointer" }}>
+              <circle cx={px} cy={py} r="14" fill="transparent" />
+              <circle cx={px} cy={py}
+                r={isClick ? 9 : isHov ? 8 : 6}
+                fill={isLarge ? "#ef4444" : dotColor}
+                fillOpacity={isClick || isHov ? 1 : 0.85}
+                stroke={isClick ? "white" : isHov ? "white" : "none"}
+                strokeWidth="2"
+                style={{ transition: "r 0.1s" }} />
+              {/* Label numéro */}
+              <text x={px} y={py - 10} textAnchor="middle" fontSize="9" fill={isLarge ? "#ef4444" : "#64748b"} fontWeight="600">
+                {i + 1}
+              </text>
+
+              {/* Tooltip survol */}
+              {isHov && !isClick && (() => {
+                const tipW = 130, tipH = 52;
+                let tx = px + 14; let ty = py - tipH - 8;
+                if (tx + tipW > W - 4) tx = px - tipW - 14;
+                if (ty < 4) ty = py + 14;
+                return (
+                  <g style={{ pointerEvents: "none" }}>
+                    <rect x={tx} y={ty} width={tipW} height={tipH} rx="5"
+                      fill="white" stroke="#e2e8f0" strokeWidth="1"
+                      style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.12))" }} />
+                    <text x={tx + 8} y={ty + 15} fontSize="10" fontWeight="700" fill="#1e293b">Point {i + 1}</text>
+                    <text x={tx + 8} y={ty + 28} fontSize="9.5" fill="#475569" fontFamily="monospace">Ŷ = {x.toFixed(3)}</text>
+                    <text x={tx + 8} y={ty + 41} fontSize="9.5" fill={residuals[i] >= 0 ? "#059669" : "#dc2626"} fontFamily="monospace">
+                      r = {residuals[i] >= 0 ? "+" : ""}{residuals[i].toFixed(3)}  (normé: {normed.toFixed(2)})
+                    </text>
+                  </g>
+                );
+              })()}
+
+              {/* Popup clic — rendu en HTML sur le SVG pour z-index fiable */}
+              {isClick && (() => {
+                // Position relative dans le SVG → convertir en % pour le div HTML
+                const pxPct = (px / W * 100).toFixed(1);
+                const pyPct = (py / H * 100).toFixed(1);
+                return null; // handled below via HTML overlay
+              })()}
+            </g>
+          );
+        })}
+      </svg>
+
+      {/* Indicateurs résidus */}
+      {(() => {
+        const SCE = residuals.reduce((s, r) => s + r * r, 0);
+        const maxNormed = MSE > 0 ? Math.max(...residuals.map(r => Math.abs(r / Math.sqrt(MSE)))) : null;
+        const hasAberrant = maxNormed !== null && maxNormed > 2;
+        return (
+          <div className="flex flex-wrap items-center gap-4 mt-2 pt-2 border-t border-gray-100 dark:border-gray-800">
+            <div className="flex items-center gap-1.5">
+              <span className="text-[11px] text-gray-400">SCE :</span>
+              <span className="text-[11px] font-mono font-semibold text-gray-600 dark:text-gray-300">{SCE.toFixed(4)}</span>
+              <span className="text-[10px] text-gray-400">(somme des carrés des écarts)</span>
+            </div>
+            {maxNormed !== null && (
+              <div className="flex items-center gap-1.5">
+                <span className="text-[11px] text-gray-400">Résidu normé max :</span>
+                <span className={`text-[11px] font-mono font-semibold ${hasAberrant ? "text-red-500 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
+                  {maxNormed.toFixed(2)}
+                </span>
+                {hasAberrant
+                  ? <span className="text-[10px] text-red-500">⚠ &gt; 2 — point potentiellement aberrant</span>
+                  : <span className="text-[10px] text-emerald-500">✓ tous &lt; 2</span>}
+              </div>
+            )}
+          </div>
+        );
+      })()}
+    </div>
+  );
+}
+
+function QQPlotSVG({ residuals, MSE, col }) {
+  if (!residuals || residuals.length < 3) return null;
+
+  const W = 280, H = 220;
+  const PAD = { l: 44, r: 16, t: 16, b: 36 };
+  const PW = W - PAD.l - PAD.r;
+  const PH = H - PAD.t - PAD.b;
+
+  // Résidus normés triés
+  const s = MSE > 0 ? Math.sqrt(MSE) : 1;
+  const normed = residuals.map(r => r / s);
+  const sorted = [...normed].sort((a, b) => a - b);
+  const n = sorted.length;
+
+  // Quantiles théoriques normaux (formule de Blom : (i - 3/8) / (n + 1/4))
+  const theoretical = sorted.map((_, i) => normalQuantile((i + 1 - 0.375) / (n + 0.25)));
+
+  // Échelles
+  const allX = theoretical, allY = sorted;
+  const xMin = Math.min(...allX) - 0.2;
+  const xMax = Math.max(...allX) + 0.2;
+  const yMin = Math.min(...allY, xMin) - 0.2;
+  const yMax = Math.max(...allY, xMax) + 0.2;
+  const sx = v => PAD.l + (v - xMin) / (xMax - xMin) * PW;
+  const sy = v => PAD.t + (1 - (v - yMin) / (yMax - yMin)) * PH;
+
+  // Couleur selon le modèle
+  const dotColor = col?.dot === "bg-indigo-500" ? "#6366f1"
+    : col?.dot === "bg-emerald-500" ? "#10b981" : "#f59e0b";
+
+  // Droite de référence y = x (normalité parfaite)
+  const x1ref = xMin, y1ref = xMin, x2ref = xMax, y2ref = xMax;
+
+  // Détection anomalies : distance à la droite > 0.65
+  const anomalies = sorted.map((yv, i) => Math.abs(yv - theoretical[i])).map(d => d > 0.65);
+
+  // Ticks
+  const ticks = [-2, -1, 0, 1, 2].filter(t => t >= xMin && t <= xMax);
+
+  return (
+    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}
+         style={{ fontFamily: "monospace", overflow: "visible" }}>
+
+      {/* Fond zone de tracé */}
+      <rect x={PAD.l} y={PAD.t} width={PW} height={PH}
+            fill="#f9fafb" stroke="#e5e7eb" strokeWidth="0.5" className="dark:fill-gray-800/50 dark:stroke-gray-700"/>
+
+      {/* Grille légère */}
+      {ticks.map(t => (
+        <g key={t}>
+          <line x1={sx(t)} y1={PAD.t} x2={sx(t)} y2={PAD.t+PH}
+                stroke="#e5e7eb" strokeWidth="0.5" strokeDasharray="3,3"/>
+          <line x1={PAD.l} y1={sy(t)} x2={PAD.l+PW} y2={sy(t)}
+                stroke="#e5e7eb" strokeWidth="0.5" strokeDasharray="3,3"/>
+        </g>
+      ))}
+
+      {/* Droite de référence (normalité parfaite y = x) */}
+      <line
+        x1={sx(x1ref)} y1={sy(y1ref)} x2={sx(x2ref)} y2={sy(y2ref)}
+        stroke="#ef4444" strokeWidth="1.2" strokeDasharray="5,3" opacity="0.7"
+      />
+
+      {/* Zone de confiance approximative (± 0.8 autour de la droite) */}
+      <polygon
+        points={[
+          `${sx(xMin)},${sy(xMin + 0.8)}`,
+          `${sx(xMax)},${sy(xMax + 0.8)}`,
+          `${sx(xMax)},${sy(xMax - 0.8)}`,
+          `${sx(xMin)},${sy(xMin - 0.8)}`,
+        ].join(" ")}
+        fill="#ef444415"
+        stroke="none"
+      />
+
       {/* Points */}
-      {yHat.map((x, i) => {
-        const px = cx(x), py = cy(residuals[i]);
-        const isHov = hovered === i;
+      {sorted.map((yv, i) => {
+        const px = sx(theoretical[i]);
+        const py = sy(yv);
+        const isAnom = anomalies[i];
         return (
-          <g key={i}
-            onMouseEnter={() => setHovered(i)}
-            onMouseLeave={() => setHovered(null)}
-            style={{ cursor: "pointer" }}>
-            {/* Zone de survol plus large */}
-            <circle cx={px} cy={py} r="10" fill="transparent" />
-            {/* Point */}
-            <circle cx={px} cy={py} r={isHov ? 6 : 4} fill={dotColor} fillOpacity={isHov ? 1 : 0.8}
-              stroke={isHov ? "white" : "none"} strokeWidth="1.5"
-              style={{ transition: "r 0.1s" }} />
-            {/* Tooltip au survol */}
-            {isHov && (() => {
-              const tipW = 90, tipH = 36, tipPad = 6;
-              // Position : au-dessus à droite si possible
-              let tx = px + 10;
-              let ty = py - tipH - 6;
-              if (tx + tipW > W - 4) tx = px - tipW - 10;
-              if (ty < 4) ty = py + 10;
-              return (
-                <g>
-                  <rect x={tx} y={ty} width={tipW} height={tipH} rx="4"
-                    fill="white" stroke="#e5e7eb" strokeWidth="0.8"
-                    style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.12))" }} />
-                  <text x={tx + tipPad} y={ty + 13} fontSize="10" fontWeight="600" fill="#111">
-                    Point {i + 1}
-                  </text>
-                  <text x={tx + tipPad} y={ty + 26} fontSize="9" fill="#6b7280" fontFamily="monospace">
-                    Ŷ={x.toFixed(2)}  r={residuals[i].toFixed(3)}
-                  </text>
-                </g>
-              );
-            })()}
+          <g key={i}>
+            <circle
+              cx={px} cy={py} r={isAnom ? 5 : 4}
+              fill={isAnom ? "#ef4444" : dotColor}
+              fillOpacity={isAnom ? 0.9 : 0.75}
+              stroke={isAnom ? "#dc2626" : "white"}
+              strokeWidth="1"
+            />
+            {isAnom && (
+              <text x={px + 6} y={py - 5} fontSize="8" fill="#dc2626" fontWeight="600">
+                {i + 1}
+              </text>
+            )}
           </g>
         );
       })}
-      {/* Labels axes */}
-      <text x={W / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#9ca3af">Ŷ</text>
-      <text x={8} y={H / 2} textAnchor="middle" fontSize="10" fill="#9ca3af" transform={`rotate(-90, 8, ${H/2})`}>Résidu</text>
+
+      {/* Axes labels */}
+      {ticks.map(t => (
+        <g key={t}>
+          <text x={sx(t)} y={PAD.t+PH+12} textAnchor="middle" fontSize="8" fill="#9ca3af">{t}</text>
+          <text x={PAD.l-4} y={sy(t)+3} textAnchor="end" fontSize="8" fill="#9ca3af">{t}</text>
+        </g>
+      ))}
+
+      {/* Titre axes */}
+      <text x={W/2} y={H-2} textAnchor="middle" fontSize="9" fill="#9ca3af">
+        Quantiles théoriques N(0,1)
+      </text>
+      <text
+        x={10} y={PAD.t + PH/2}
+        textAnchor="middle" fontSize="9" fill="#9ca3af"
+        transform={`rotate(-90, 10, ${PAD.t + PH/2})`}
+      >
+        Résidus normés
+      </text>
+
+      {/* Légende */}
+      <line x1={PAD.l+4} y1={PAD.t+8} x2={PAD.l+18} y2={PAD.t+8}
+            stroke="#ef4444" strokeWidth="1.2" strokeDasharray="5,3" opacity="0.7"/>
+      <text x={PAD.l+21} y={PAD.t+11} fontSize="8" fill="#6b7280">Droite de normalité</text>
     </svg>
   );
 }
@@ -1218,6 +1513,8 @@
     factors.forEach(f => { fv[f.id] = 0; });
     return fv;
   });
+  // Réticule
+  const [cursor, setCursor] = React.useState(null); // { cx, cy, c1, c2, z } ou null
 
   const contFactors = factors.filter(f => f.continuous);
   const f1 = contFactors[f1Idx] || contFactors[0];
@@ -1355,7 +1652,21 @@
 
       {/* SVG isoréponses */}
       <div className="overflow-x-auto">
-        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="font-mono" style={{ background: "var(--tw-bg-opacity, white)", overflow: "visible" }}>
+        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="font-mono" style={{ background: "var(--tw-bg-opacity, white)", overflow: "visible" }}
+          onMouseMove={e => {
+            const rect = e.currentTarget.getBoundingClientRect();
+            const svgX = (e.clientX - rect.left) * (W / rect.width);
+            const svgY = (e.clientY - rect.top)  * (H / rect.height);
+            if (svgX < PAD_L || svgX > PAD_L + PW || svgY < PAD_T || svgY > PAD_T + PH) {
+              setCursor(null); return;
+            }
+            const c1 = ((svgX - PAD_L) / PW) * 2 - 1;
+            const c2 = 1 - ((svgY - PAD_T) / PH) * 2;
+            const z  = predict(c1, c2);
+            setCursor({ cx: svgX, cy: svgY, c1, c2, z });
+          }}
+          onMouseLeave={() => setCursor(null)}
+        >
           {/* Zone de tracé */}
           <rect x={PAD_L} y={PAD_T} width={PW} height={PH} fill="#f9fafb" stroke="#e5e7eb" strokeWidth="0.5" />
 
@@ -1431,6 +1742,64 @@
             transform={`rotate(-90, 10, ${PAD_T + PH / 2})`}>
             {f2.name}{f2.unit ? ` (${f2.unit})` : ""}
           </text>
+
+          {/* ── Réticule interactif ── */}
+          {cursor && (() => {
+            const { cx, cy, c1, c2, z } = cursor;
+            const r1 = toReal(f1, c1);
+            const r2 = toReal(f2, c2);
+
+            // Tooltip dimensions
+            const tipW = 110, tipH = 52, tipPad = 7;
+            let tx = cx + 12;
+            let ty = cy - tipH - 8;
+            if (tx + tipW > W - 4) tx = cx - tipW - 12;
+            if (ty < PAD_T)        ty = cy + 10;
+
+            return (
+              <g style={{ pointerEvents: "none" }}>
+                {/* Ligne verticale */}
+                <line
+                  x1={cx} y1={PAD_T} x2={cx} y2={PAD_T + PH}
+                  stroke="#6366f1" strokeWidth="0.8" strokeDasharray="4,3" opacity="0.7"
+                />
+                {/* Ligne horizontale */}
+                <line
+                  x1={PAD_L} y1={cy} x2={PAD_L + PW} y2={cy}
+                  stroke="#6366f1" strokeWidth="0.8" strokeDasharray="4,3" opacity="0.7"
+                />
+                {/* Point central */}
+                <circle cx={cx} cy={cy} r="4" fill="#6366f1" fillOpacity="0.9" stroke="white" strokeWidth="1.5" />
+
+                {/* Graduation X en bas */}
+                <line x1={cx} y1={PAD_T+PH} x2={cx} y2={PAD_T+PH+5} stroke="#6366f1" strokeWidth="1" />
+                <text x={cx} y={PAD_T+PH+14} textAnchor="middle" fontSize="8" fill="#6366f1" fontWeight="600">
+                  {r1}{f1.unit ? ` ${f1.unit}` : ""}
+                </text>
+
+                {/* Graduation Y à gauche */}
+                <line x1={PAD_L-5} y1={cy} x2={PAD_L} y2={cy} stroke="#6366f1" strokeWidth="1" />
+                <text x={PAD_L-7} y={cy+3} textAnchor="end" fontSize="8" fill="#6366f1" fontWeight="600">
+                  {r2}{f2.unit ? ` ${f2.unit}` : ""}
+                </text>
+
+                {/* Tooltip */}
+                <rect x={tx} y={ty} width={tipW} height={tipH} rx="5"
+                  fill="white" stroke="#e5e7eb" strokeWidth="0.8"
+                  style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.15))" }}
+                />
+                <text x={tx+tipPad} y={ty+14} fontSize="9" fontWeight="700" fill="#111">
+                  Ŷ = {z.toFixed(3)}
+                </text>
+                <text x={tx+tipPad} y={ty+27} fontSize="8" fill="#6b7280">
+                  {f1.name||f1.id} : {r1}{f1.unit ? ` ${f1.unit}` : ""}
+                </text>
+                <text x={tx+tipPad} y={ty+40} fontSize="8" fill="#6b7280">
+                  {f2.name||f2.id} : {r2}{f2.unit ? ` ${f2.unit}` : ""}
+                </text>
+              </g>
+            );
+          })()}
         </svg>
       </div>
 
@@ -1449,11 +1818,325 @@
 
 // ─── composant principal ──────────────────────────────────────────────────────
 
-export default function PlanFactoriel() {
+// ─── Sous-composant modal import Excel/CSV ────────────────────────────────────
+function ExcelImportModal({ onClose, excelDragOver, setExcelDragOver, importFromExcel, excelImportError, setExcelImportError }) {
+  const [xlsTab, setXlsTab] = React.useState('info');
+
+  const TABS = [
+    { id: 'info',      label: '① Info' },
+    { id: 'meta',      label: '② Métadonnées' },
+    { id: 'facteurs',  label: '③ Facteurs' },
+    { id: 'reponses',  label: '④ Réponses' },
+    { id: 'matrice',   label: '⑤ Matrice' },
+  ];
+
+  const downloadTemplate = async () => {
+    if (!window.XLSX) {
+      await new Promise((res, rej) => {
+        const s = document.createElement('script');
+        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
+        s.onload = res; s.onerror = rej;
+        document.head.appendChild(s);
+      });
+    }
+    const XLSX = window.XLSX;
+
+    // Feuille Info
+    const wsInfo = XLSX.utils.aoa_to_sheet([
+      ["MODÈLE DE FICHIER — Plan d'expériences BTS Métiers de la Chimie"],
+      [],
+      ['Ce fichier contient 4 feuilles à remplir :'],
+      ["• Métadonnées : titre, contexte, difficulté de l'exemple"],
+      ['• Facteurs    : liste des facteurs avec leurs niveaux réels'],
+      ['• Réponses    : liste des grandeurs mesurées'],
+      ['• Matrice     : plan avec les niveaux codés (-1, 0, +1) et les mesures'],
+      [],
+      ['RÈGLES IMPORTANTES :'],
+      ['• Colonne "ID" : utiliser X1, X2, X3… pour les facteurs et Y1, Y2… pour les réponses'],
+      ["• Matrice : n'utiliser que -1, 0 ou +1 dans les colonnes Xi_niveau"],
+      ['• Les valeurs réelles sont dans la feuille Facteurs (Niveau bas / Niveau haut)'],
+      ['• Ne pas modifier les noms de feuilles ni les en-têtes de colonnes'],
+    ]);
+    wsInfo['!cols'] = [{ wch: 80 }];
+
+    // Feuille Métadonnées
+    const wsMeta = XLSX.utils.aoa_to_sheet([
+      ['Champ',          'Valeur',               'Description'],
+      ['Titre',          "Mon plan d'expériences", "Nom de l'expérience"],
+      ['ID',             'mon_plan',              'Identifiant court (sans espaces)'],
+      ['Contexte',       '2 facteurs · Rendement',  'Description courte'],
+      ['Difficulté',     'débutant',              'débutant / intermédiaire / avancé'],
+      ['Données réelles','Non',                   'Oui ou Non'],
+      ['Source',         '',                      'Référence bibliographique (optionnel)'],
+    ]);
+    wsMeta['!cols'] = [{ wch: 16 }, { wch: 28 }, { wch: 36 }];
+
+    // Feuille Facteurs
+    const wsFact = XLSX.utils.aoa_to_sheet([
+      ['ID', 'Nom',          'Unité', 'Type',    'Niveau bas (-1)', 'Niveau haut (+1)'],
+      ['X1', 'Température',  '°C',    'Continu', 50,                80],
+      ['X2', 'Durée',        'min',   'Continu', 25,                65],
+      ['X3', 'Nature résine','',      'Qualitatif','Résine A',      'Résine B'],
+    ]);
+    wsFact['!cols'] = [{ wch: 6 }, { wch: 18 }, { wch: 8 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
+
+    // Feuille Réponses
+    const wsResp = XLSX.utils.aoa_to_sheet([
+      ['ID', 'Nom',                    'Unité'],
+      ['Y1', 'Rigidité',               'MPa'],
+      ['Y2', 'Résistance aux chocs',   'kJ/m²'],
+    ]);
+    wsResp['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 10 }];
+
+    // Feuille Matrice
+    const wsMat = XLSX.utils.aoa_to_sheet([
+      ['Essai', 'X1_niveau', 'X2_niveau', 'X3_niveau', 'Y1',   'Y2'],
+      [1,        -1,          -1,           -1,          '',     ''],
+      [2,         1,          -1,           -1,          '',     ''],
+      [3,        -1,           1,           -1,          '',     ''],
+      [4,         1,           1,           -1,          '',     ''],
+      [5,        -1,          -1,            1,          '',     ''],
+      [6,         1,          -1,            1,          '',     ''],
+      [7,        -1,           1,            1,          '',     ''],
+      [8,         1,           1,            1,          '',     ''],
+    ]);
+    wsMat['!cols'] = [{ wch: 7 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 8 }];
+
+    const wb = XLSX.utils.book_new();
+    XLSX.utils.book_append_sheet(wb, wsInfo,  'Info');
+    XLSX.utils.book_append_sheet(wb, wsMeta,  'Métadonnées');
+    XLSX.utils.book_append_sheet(wb, wsFact,  'Facteurs');
+    XLSX.utils.book_append_sheet(wb, wsResp,  'Réponses');
+    XLSX.utils.book_append_sheet(wb, wsMat,   'Matrice');
+    XLSX.writeFile(wb, 'modele_plan.xlsx');
+  };
+
+  return (
+    <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
+      <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
+
+        {/* Header */}
+        <div className="sticky top-0 bg-white dark:bg-gray-950 border-b border-gray-100 dark:border-gray-800 px-6 py-4 flex items-center justify-between z-10">
+          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Importer depuis Excel / CSV</h2>
+          <button onClick={onClose} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
+            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
+              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
+            </svg>
+          </button>
+        </div>
+
+        <div className="px-6 py-5 flex flex-col gap-4">
+
+          {/* Zone drag & drop */}
+          <div
+            onDragOver={e => { e.preventDefault(); setExcelDragOver(true); }}
+            onDragLeave={() => setExcelDragOver(false)}
+            onDrop={e => { e.preventDefault(); setExcelDragOver(false); const f = e.dataTransfer.files[0]; if (f) importFromExcel(f); }}
+            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${excelDragOver ? "border-amber-400 bg-amber-50 dark:bg-amber-900/20" : "border-gray-200 dark:border-gray-700"}`}>
+            <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">Glissez votre fichier ici</p>
+            <p className="text-xs text-gray-400 mb-3">.xlsx · .xls · .csv acceptés</p>
+            <label className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-400 transition-colors cursor-pointer">
+              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-4">
+                <path d="M9.25 13.25a.75.75 0 001.5 0V4.636l2.955 3.129a.75.75 0 001.09-1.03l-4.25-4.5a.75.75 0 00-1.09 0l-4.25 4.5a.75.75 0 101.09 1.03L9.25 4.636v8.614z"/>
+                <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z"/>
+              </svg>
+              Parcourir…
+              <input type="file" accept=".xlsx,.xls,.csv" className="hidden"
+                onChange={e => { const f = e.target.files[0]; if (f) importFromExcel(f); e.target.value = ''; }} />
+            </label>
+          </div>
+
+          {/* Erreur */}
+          {excelImportError && (
+            <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 px-3 py-2">
+              <p className="text-xs font-medium text-red-600 dark:text-red-400 mb-0.5">Erreur d'import</p>
+              <p className="text-xs text-red-500 dark:text-red-400">{excelImportError}</p>
+            </div>
+          )}
+
+          {/* Format — 5 onglets */}
+          <div className="rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
+            {/* Tabs */}
+            <div className="border-b border-gray-200 dark:border-gray-700 px-3 pt-3 pb-0">
+              <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-2">
+                Structure du fichier Excel — <span className="text-amber-600 dark:text-amber-400">5 feuilles</span>
+              </p>
+              <div className="flex gap-1 flex-wrap">
+                {TABS.map(t => (
+                  <button key={t.id} onClick={() => setXlsTab(t.id)}
+                    className={`px-2.5 py-1.5 text-[10px] font-medium rounded-t-lg border border-b-0 transition-colors ${
+                      xlsTab === t.id
+                        ? 'bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-700 text-amber-600 dark:text-amber-400'
+                        : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
+                    }`}>
+                    {t.label}
+                  </button>
+                ))}
+              </div>
+            </div>
+
+            {/* Tab Info */}
+            {xlsTab === 'info' && (
+              <div className="p-3 space-y-2 text-[11px]">
+                <p className="font-semibold text-gray-700 dark:text-gray-200">Le fichier Excel doit contenir 5 feuilles dans cet ordre :</p>
+                <div className="space-y-1.5">
+                  {[
+                    ['amber','① Info',"Cette feuille — mode d'emploi (non lue à l'import)"],
+                    ['indigo','② Métadonnées','Titre, contexte, difficulté, source'],
+                    ['emerald','③ Facteurs','ID (X1…), Nom, Unité, Type, Niveaux bas/haut'],
+                    ['violet','④ Réponses','ID (Y1…), Nom, Unité'],
+                    ['sky','⑤ Matrice','Essai | X1_niveau … | Y1 … (valeurs −1/0/+1 et mesures)'],
+                  ].map(([c, label, desc]) => (
+                    <div key={label} className="flex items-start gap-2">
+                      <span className={`shrink-0 text-[10px] font-semibold text-${c}-600 dark:text-${c}-400 bg-${c}-50 dark:bg-${c}-900/30 rounded px-1.5 py-0.5 w-28 text-center`}>{label}</span>
+                      <span className="text-gray-500 dark:text-gray-400">{desc}</span>
+                    </div>
+                  ))}
+                </div>
+                <p className="text-[10px] text-gray-400 pt-1 border-t border-gray-200 dark:border-gray-700">
+                  Seules les feuilles Facteurs, Réponses et Matrice sont obligatoires. Métadonnées est optionnelle mais recommandée.
+                  Pour CSV, les sections sont séparées par des lignes <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">=== TITRE ===</code>.
+                </p>
+              </div>
+            )}
+
+            {/* Tab Métadonnées */}
+            {xlsTab === 'meta' && (
+              <div className="p-3">
+                <p className="text-[10px] text-gray-400 mb-2">Feuille optionnelle. Renseigne le titre et les infos de l'exemple.</p>
+                <table className="text-[10px] font-mono border-collapse w-full">
+                  <thead><tr className="bg-gray-200 dark:bg-gray-700">
+                    {["Champ","Valeur","Description"].map(h => <th key={h} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left text-gray-600 dark:text-gray-300 font-semibold">{h}</th>)}
+                  </tr></thead>
+                  <tbody>
+                    {[
+                      ["Titre","Mon expérience","Nom affiché"],
+                      ["ID","mon_plan","Identifiant court"],
+                      ["Contexte","2 facteurs · Rendement","Description brève"],
+                      ["Difficulté","débutant","débutant / intermédiaire / avancé"],
+                      ["Données réelles","Non","Oui ou Non"],
+                      ["Source","","Référence (optionnel)"],
+                    ].map((row,i) => (
+                      <tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>
+                        {row.map((cell,j) => <td key={j} className="border border-gray-200 dark:border-gray-700 px-1.5 py-1 text-gray-600 dark:text-gray-300">{cell}</td>)}
+                      </tr>
+                    ))}
+                  </tbody>
+                </table>
+              </div>
+            )}
+
+            {/* Tab Facteurs */}
+            {xlsTab === 'facteurs' && (
+              <div className="p-3">
+                <p className="text-[10px] text-gray-400 mb-2">Une ligne par facteur. <strong className="text-gray-500">ID obligatoire</strong> : X1, X2, X3…</p>
+                <table className="text-[10px] font-mono border-collapse w-full">
+                  <thead><tr className="bg-gray-200 dark:bg-gray-700">
+                    {["ID","Nom","Unité","Type","Niveau bas (−1)","Niveau haut (+1)"].map(h => <th key={h} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left text-gray-600 dark:text-gray-300 font-semibold">{h}</th>)}
+                  </tr></thead>
+                  <tbody>
+                    {[["X1","Température","°C","Continu","50","80"],["X2","Durée","min","Continu","25","65"],["X3","Nature résine","","Qualitatif","Résine A","Résine B"]].map((row,i) => (
+                      <tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>
+                        {row.map((cell,j) => <td key={j} className="border border-gray-200 dark:border-gray-700 px-1.5 py-1 text-gray-600 dark:text-gray-300">{cell}</td>)}
+                      </tr>
+                    ))}
+                  </tbody>
+                </table>
+              </div>
+            )}
+
+            {/* Tab Réponses */}
+            {xlsTab === 'reponses' && (
+              <div className="p-3">
+                <p className="text-[10px] text-gray-400 mb-2">Une ligne par réponse mesurée. <strong className="text-gray-500">ID obligatoire</strong> : Y1, Y2…</p>
+                <table className="text-[10px] font-mono border-collapse w-full">
+                  <thead><tr className="bg-gray-200 dark:bg-gray-700">
+                    {["ID","Nom","Unité"].map(h => <th key={h} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left text-gray-600 dark:text-gray-300 font-semibold">{h}</th>)}
+                  </tr></thead>
+                  <tbody>
+                    {[["Y1","Rigidité","MPa"],["Y2","Résistance aux chocs","kJ/m²"]].map((row,i) => (
+                      <tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>
+                        {row.map((cell,j) => <td key={j} className="border border-gray-200 dark:border-gray-700 px-1.5 py-1 text-gray-600 dark:text-gray-300">{cell}</td>)}
+                      </tr>
+                    ))}
+                  </tbody>
+                </table>
+              </div>
+            )}
+
+            {/* Tab Matrice */}
+            {xlsTab === 'matrice' && (
+              <div className="p-3">
+                <p className="text-[10px] text-gray-400 mb-2">
+                  En-têtes : <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">Essai</code> puis
+                  <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded mx-1">X1_niveau</code>…
+                  puis <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">Y1</code>…
+                  Valeurs −1, 0 ou +1 uniquement pour les niveaux.
+                </p>
+                <table className="text-[10px] font-mono border-collapse w-full">
+                  <thead><tr className="bg-gray-200 dark:bg-gray-700">
+                    {["Essai","X1_niveau","X2_niveau","Y1","Y2"].map(h => (
+                      <th key={h} className={`border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-left font-semibold ${
+                        h.endsWith('_niveau') ? 'text-indigo-600 dark:text-indigo-400'
+                        : h.startsWith('Y') ? 'text-amber-600 dark:text-amber-400'
+                        : 'text-gray-600 dark:text-gray-300'
+                      }`}>{h}</th>
+                    ))}
+                  </tr></thead>
+                  <tbody>
+                    {[[1,-1,-1,"",""],[2,1,-1,"68.2",""],[3,-1,1,"",""],[4,1,1,"71.5",""]].map((row,i) => (
+                      <tr key={i} className={i%2===0?"bg-white dark:bg-gray-900":"bg-gray-50 dark:bg-gray-800/50"}>
+                        {row.map((cell,j) => <td key={j} className={`border border-gray-200 dark:border-gray-700 px-1.5 py-1 ${cell===""?"text-gray-300":"text-gray-600 dark:text-gray-300"} ${j===3&&cell?"text-amber-600 dark:text-amber-400 font-semibold":""}`}>{cell}</td>)}
+                      </tr>
+                    ))}
+                  </tbody>
+                </table>
+              </div>
+            )}
+          </div>
+
+          {/* Boutons */}
+          <div className="flex gap-2 mt-1">
+            <button onClick={onClose}
+              className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
+              Fermer
+            </button>
+            <button onClick={downloadTemplate}
+              className="flex-1 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-400 transition-colors">
+              ↓ Télécharger le modèle .xlsx
+            </button>
+          </div>
+        </div>
+      </div>
+    </div>
+  );
+}
+
+
+function PlanFactorielInner() {
   const { theme } = useTheme();
   void ChevronDownIcon;
 
-  const [part, setPart] = useState(1);
+  const [part, setPart] = useState(0); // 0=accueil, 1=facteurs, 2=matrice, 3=modèle, 4=résultats
+  // ── États écran d'accueil ────────────────────────────────────────────────
+  const [welcomeModal, setWelcomeModal] = useState(null);
+  const [showWelcomePopup, setShowWelcomePopup] = useState(false);
+  const [showExportPopup, setShowExportPopup] = useState(false);   // popup export depuis "Exemple chargé"
+  const [showQuitConfirm, setShowQuitConfirm] = useState(false);   // popup confirmation quitter sans sauvegarder
+  const [dataModified, setDataModified] = useState(false);         // true si l'utilisateur a modifié qq chose
+  const [newNbFactors, setNewNbFactors] = useState(2);
+  const [newNbResponses, setNewNbResponses] = useState(1);
+  const [newMeta, setNewMeta] = useState({ title: '', context: '', difficulty: 'débutant' });
+  const [jsonPasteText, setJsonPasteText] = useState('');
+  const [jsonImportError, setJsonImportError] = useState(null);
+  const [jsonDragOver, setJsonDragOver] = useState(false);
+  const [excelImportError, setExcelImportError] = useState(null);
+  const [excelDragOver, setExcelDragOver] = useState(false);
+  const [exampleEditData, setExampleEditData] = useState(null); // données de l'exemple sélectionné
+  // ── Mode compact ──────────────────────────────────────────────────────────
+  const { compact: isCompact, setCompact } = useCompact();
+  const cardCls = isCompact ? "border rounded-lg p-3" : "border-2 rounded-xl p-5";
+  const cardSpace = isCompact ? "space-y-2" : "space-y-4";
   const [factors, setFactors] = useState(DEFAULT_FACTORS.map(f => ({ ...f, low: { ...f.low }, high: { ...f.high } })));
   const [responses, setResponses] = useState(DEFAULT_RESPONSES.map(r => ({ ...r })));
   const [centerPoint, setCenterPoint] = useState({ ...DEFAULT_CENTER });
@@ -1484,6 +2167,9 @@
   const [importedExamples, setImportedExamples] = useState([]);
   const [editMode, setEditMode] = useState(false);
   const [editMeta, setEditMeta] = useState({ id: "", title: "", context: "", difficulty: "débutant", real_data: false, source: "" });
+  const [validationHelpFit, setValidationHelpFit] = useState(null); // { fit, modelName }
+  const [improvementHelpFit, setImprovementHelpFit] = useState(null); // { fit, verdict, modelName, modelTerms }
+  const [nsTermHelp, setNsTermHelp] = useState(null); // { term, label, p, coeff, isInteraction, dfE, se }
 
   const loadExample = async (ex) => {
     setLoadError(null);
@@ -1502,11 +2188,96 @@
       setActiveModelId(1);
       setMatrix(m);
       setLoadedExampleId(ex.file);
+      // Remplir editMeta depuis les champs de exampleFiles.js et/ou data.meta
+      setEditMeta({
+        id:         data.meta?.id         || ex.file.replace('.json',''),
+        title:      data.meta?.title      || ex.title      || '',
+        context:    data.meta?.context    || ex.context    || '',
+        difficulty: data.meta?.difficulty || ex.difficulty || 'débutant',
+        real_data:  data.meta?.real_data  ?? ex.real_data  ?? false,
+        source:     data.meta?.source     || '',
+      });
       setSidebarOpen(false);
+      setWelcomeModal(null);
+      setPart(1);
     } catch (e) {
       console.error("Erreur chargement exemple:", e);
       setLoadError(e.message);
     }
+  };
+
+  // ── Créer un nouveau plan depuis l'écran d'accueil ──────────────────────────
+  const createNewPlan = (nbFactors, nbResponses, meta) => {
+    const newFactors = Array.from({ length: nbFactors }, (_, i) => ({
+      id: `X${i+1}`, name: `Facteur ${i+1}`, unit: '', continuous: true,
+      low: { real: 0, coded: -1 }, high: { real: 1, coded: 1 },
+    }));
+    const newResponses = Array.from({ length: nbResponses }, (_, i) => ({
+      id: `Y${i+1}`, name: `Réponse ${i+1}`, unit: '',
+    }));
+    const def = computeDefaultModel(newFactors);
+    setFactors(newFactors);
+    setResponses(newResponses);
+    setCenterPoint({ ...DEFAULT_CENTER });
+    setModelDefault(def);
+    setModels([{ id: 1, name: 'Modèle 1', terms: [...def], preset: 'default' }]);
+    setActiveModelId(1);
+    setMatrix(null);
+    setLoadedExampleId(null);
+    setEditMode(false);
+    setEditMeta({
+      id: (meta?.title||'').toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'') || 'nouveau',
+      title:      meta?.title      || '',
+      context:    meta?.context    || (nbFactors + ' facteur(s)'),
+      difficulty: meta?.difficulty || 'débutant',
+      real_data: false, source: '',
+    });
+    setWelcomeModal(null);
+    setPart(1);
+  };
+
+  // ── Importer JSON depuis texte (copier-coller) ou fichier ─────────────────
+  const importFromJsonText = (text) => {
+    setJsonImportError(null);
+    try {
+      const data = JSON.parse(text);
+      const errors = [];
+      if (!Array.isArray(data.factors) || data.factors.length < 1) errors.push("'factors' manquant");
+      if (!Array.isArray(data.responses) || data.responses.length < 1) errors.push("'responses' manquant");
+      if (errors.length > 0) { setJsonImportError(errors.join(' · ')); return; }
+      const { factors: f, responses: r, centerPoint: cp, modelDefault: md, matrix: m } = loadExampleData(data);
+      setFactors(f); setResponses(r); setCenterPoint(cp); setModelDefault(md);
+      setModels([{ id: 1, name: 'Modèle 1', terms: [...md], preset: 'default' }]);
+      setActiveModelId(1); setMatrix(m);
+      setLoadedExampleId(data.meta?.id || 'import.json');
+      setEditMeta({
+        id:         data.meta?.id         || '',
+        title:      data.meta?.title      || '',
+        context:    data.meta?.context    || '',
+        difficulty: data.meta?.difficulty || 'débutant',
+        real_data:  data.meta?.real_data  ?? false,
+        source:     data.meta?.source     || '',
+      });
+      setWelcomeModal(null); setPart(1);
+    } catch (err) {
+      setJsonImportError('JSON invalide : ' + err.message);
+    }
+  };
+
+  // ── Télécharger un modèle CSV ──────────────────────────────────────────────
+  const downloadCsvTemplate = () => {
+    const header = 'id,coded_X1,coded_X2,real_X1,real_X2,Y1';
+    const rows = [
+      '1,-1,-1,0,0,',
+      '2,1,-1,1,0,',
+      '3,-1,1,0,1,',
+      '4,1,1,1,1,',
+    ];
+    const csv = [header, ...rows].join('\n');
+    const blob = new Blob([csv], { type: 'text/csv' });
+    const url = URL.createObjectURL(blob);
+    const a = document.createElement('a'); a.href = url; a.download = 'modele_plan.csv'; a.click();
+    URL.revokeObjectURL(url);
   };
 
   const resetToNew = () => {
@@ -1522,6 +2293,7 @@
     setEditMode(false);
     setEditMeta({ id: "", title: "", context: "", difficulty: "débutant", real_data: false, source: "" });
     setSidebarOpen(false);
+    setPart(0);
   };
 
   // ── édition exemple ──
@@ -1631,6 +2403,205 @@
     reader.readAsText(file);
   };
 
+  // ── Import depuis Excel/CSV ─────────────────────────────────────────────────
+  const importFromExcel = async (file) => {
+    setExcelImportError(null);
+    // Charger SheetJS si besoin
+    if (!window.XLSX) {
+      await new Promise((resolve, reject) => {
+        const s = document.createElement('script');
+        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
+        s.onload = resolve; s.onerror = reject;
+        document.head.appendChild(s);
+      });
+    }
+    const XLSX = window.XLSX;
+    try {
+      const buf = await file.arrayBuffer();
+      const wb = XLSX.read(buf, { type: 'array' });
+
+      // ── Lire la feuille "Plan" (ou la première feuille) ──────────────────
+      const sheetName = wb.SheetNames.find(s => s.toLowerCase() === 'matrice' || s.toLowerCase() === 'plan') || wb.SheetNames.find(s => !['info','métadonnées','metadonnees','facteurs','réponses','reponses'].includes(s.toLowerCase())) || wb.SheetNames[0];
+      const ws = wb.Sheets[sheetName];
+      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
+      if (rows.length < 2) { setExcelImportError("Le fichier est vide ou ne contient qu'une ligne d'en-têtes."); return; }
+
+      const headers = rows[0].map(h => String(h).trim());
+      const dataRows = rows.slice(1).filter(r => r.some(c => c !== ''));
+
+      // ── Détecter les colonnes ─────────────────────────────────────────────
+      // Format attendu : Essai | Xi_code | Xi_reel | Yi
+      // Ou : id | coded_Xi | real_Xi | Yi
+      const codeIdxs = [];  // indices des colonnes codées
+      const realIdxs = [];  // indices des colonnes réelles
+      const yIdxs = [];     // indices des colonnes réponses
+      const factorIds = [];
+      const responseIds = [];
+
+      headers.forEach((h, i) => {
+        const hl = h.toLowerCase();
+        if (hl === 'essai' || hl === 'id' || hl === '#') return;
+        // Colonnes codées : coded_X1, X1_code, X1 (code), col contenant "cod"
+        if (hl.includes('cod') || hl.match(/^x\d+_?c/i)) {
+          const id = h.match(/x\d+/i)?.[0]?.toUpperCase() || `X${codeIdxs.length + 1}`;
+          codeIdxs.push({ idx: i, id });
+          if (!factorIds.includes(id)) factorIds.push(id);
+        }
+        // Colonnes réelles : real_X1, X1_reel, X1 (réel)
+        else if (hl.includes('reel') || hl.includes('réel') || hl.includes('real') || hl.match(/^x\d+_?r/i)) {
+          const id = h.match(/x\d+/i)?.[0]?.toUpperCase() || `X${realIdxs.length + 1}`;
+          realIdxs.push({ idx: i, id });
+        }
+        // Colonnes réponses : Y1, Y2, réponse
+        else if (hl.match(/^y\d*/i) || hl.includes('réponse') || hl.includes('reponse') || hl.includes('response')) {
+          const id = h.match(/y\d*/i)?.[0]?.toUpperCase() || `Y${yIdxs.length + 1}`;
+          yIdxs.push({ idx: i, id, name: h });
+          if (!responseIds.includes(id)) responseIds.push(id);
+        }
+      });
+
+      // ── Cas CSV simple : si peu de colonnes détectées, essayer format basique ─
+      if (codeIdxs.length === 0 && realIdxs.length === 0) {
+        // Essayer de détecter des facteurs par position
+        // Ex : id, X1, X2, Y1 → colonnes 1..n-1 = facteurs, dernière = réponse
+        const numCols = headers.length;
+        if (numCols >= 3) {
+          for (let i = 1; i < numCols - 1; i++) {
+            const id = headers[i].match(/x\d+/i)?.[0]?.toUpperCase() || `X${i}`;
+            codeIdxs.push({ idx: i, id });
+            factorIds.push(id);
+          }
+          const lastH = headers[numCols - 1];
+          const yId = lastH.match(/y\d*/i)?.[0]?.toUpperCase() || 'Y1';
+          yIdxs.push({ idx: numCols - 1, id: yId, name: lastH });
+          responseIds.push(yId);
+        }
+      }
+
+      if (factorIds.length === 0) {
+        setExcelImportError("Impossible de détecter les colonnes de facteurs. Vérifiez que les en-têtes contiennent 'coded_Xi' ou 'Xi_code' pour les colonnes codées.");
+        return;
+      }
+
+      // ── Lire la feuille "Métadonnées" si disponible ──────────────────────────
+      const importedMeta = { id:'', title:'', context:'', difficulty:'débutant', real_data:false, source:'' };
+      const metaSheetName = wb.SheetNames.find(s => s.toLowerCase().includes('meta') || s.toLowerCase().includes('info'));
+      if (metaSheetName) {
+        const wsMeta = wb.Sheets[metaSheetName];
+        const metaRows = XLSX.utils.sheet_to_json(wsMeta, { header: 1, defval: '' });
+        metaRows.forEach(r => {
+          const key = String(r[0] || '').toLowerCase().trim();
+          const val = String(r[1] || '').trim();
+          if (key.includes('titre') || key.includes('title')) importedMeta.title = val;
+          else if (key === 'id') importedMeta.id = val;
+          else if (key.includes('context')) importedMeta.context = val;
+          else if (key.includes('difficult')) importedMeta.difficulty = val || 'débutant';
+          else if (key.includes('source')) importedMeta.source = val;
+          else if (key.includes('réel') || key.includes('real')) importedMeta.real_data = val.toLowerCase() === 'oui' || val === 'true';
+        });
+      }
+
+      // ── Lire la feuille "Facteurs" si disponible ───────────────────────────
+      const factorMeta = {};
+      const factSheetName2 = wb.SheetNames.find(s => s.toLowerCase().includes('facteur'));
+      if (factSheetName2) {
+        const wsFact = wb.Sheets[factSheetName2];
+        const factRows = XLSX.utils.sheet_to_json(wsFact, { header: 1, defval: '' }).slice(1);
+        factRows.forEach(r => {
+          if (r[0]) factorMeta[String(r[0]).trim()] = {
+            name: String(r[1] || r[0]).trim(),
+            unit: String(r[2] || '').trim(),
+            low: isNaN(+r[4]) ? null : +r[4],
+            high: isNaN(+r[5]) ? null : +r[5],
+          };
+        });
+      }
+
+      // ── Construire les facteurs ────────────────────────────────────────────
+      const builtFactors = factorIds.map((id, fi) => {
+        const meta = factorMeta[id] || {};
+        const codeCol = codeIdxs.find(c => c.id === id);
+        const realCol = realIdxs.find(c => c.id === id);
+        // Détecter les niveaux depuis les données
+        const codedVals = codeCol ? [...new Set(dataRows.map(r => +r[codeCol.idx]).filter(v => !isNaN(v)))] : [-1, 1];
+        const realVals = realCol ? dataRows.map(r => +r[realCol.idx]) : [];
+        const lowReal = meta.low ?? (realVals.length ? Math.min(...realVals.filter(v => !isNaN(v))) : 0);
+        const highReal = meta.high ?? (realVals.length ? Math.max(...realVals.filter(v => !isNaN(v))) : 1);
+        return {
+          id,
+          name: meta.name || id,
+          unit: meta.unit || '',
+          continuous: true,
+          low: { real: lowReal, coded: -1 },
+          high: { real: highReal, coded: 1 },
+        };
+      });
+
+      // ── Lire la feuille "Réponses" si disponible ─────────────────────────────
+      const responseMeta = {};
+      const respSheetName = wb.SheetNames.find(s => s.toLowerCase().includes('réponse') || s.toLowerCase().includes('reponse') || s.toLowerCase() === 'responses');
+      if (respSheetName) {
+        const wsResp = wb.Sheets[respSheetName];
+        const respRows = XLSX.utils.sheet_to_json(wsResp, { header: 1, defval: '' }).slice(1);
+        respRows.forEach(r => {
+          if (r[0]) responseMeta[String(r[0]).trim().toUpperCase()] = {
+            name: String(r[1] || r[0]).trim(),
+            unit: String(r[2] || '').trim(),
+          };
+        });
+      }
+
+      // ── Construire les réponses ───────────────────────────────────────────
+      const builtResponses = yIdxs.length > 0
+        ? yIdxs.map(({ id, name }) => {
+            const meta = responseMeta[id.toUpperCase()] || {};
+            return { id, name: meta.name || name || id, unit: meta.unit || '' };
+          })
+        : [{ id: 'Y1', name: 'Réponse 1', unit: '' }];
+
+      // ── Construire la matrice ─────────────────────────────────────────────
+      const builtMatrix = dataRows.map((row, ri) => {
+        const coded = {}, real = {};
+        factorIds.forEach((id, fi) => {
+          const codeCol = codeIdxs.find(c => c.id === id);
+          const realCol = realIdxs.find(c => c.id === id);
+          coded[id] = codeCol ? (+row[codeCol.idx] || 0) : 0;
+          real[id] = realCol ? (+row[realCol.idx] || 0) : 0;
+        });
+        const responses = {};
+        yIdxs.forEach(({ idx, id }) => {
+          const v = row[idx];
+          responses[id] = v === '' || v === null || v === undefined ? '' : +v || '';
+        });
+        return { id: ri + 1, coded, real, center: Math.abs(coded[factorIds[0]]) < 0.5, responses };
+      });
+
+      // ── Charger ───────────────────────────────────────────────────────────
+      const def = computeDefaultModel(builtFactors);
+      setFactors(builtFactors);
+      setResponses(builtResponses);
+      setCenterPoint({ present: builtMatrix.some(r => r.center), replicates: 1 });
+      setModelDefault(def);
+      setModels([{ id: 1, name: 'Modèle 1', terms: [...def], preset: 'default' }]);
+      setActiveModelId(1);
+      setMatrix(builtMatrix);
+      setLoadedExampleId(importedMeta.id || file.name);
+      setEditMeta({
+        id:         importedMeta.id         || file.name.replace(/\.[^.]+$/, ''),
+        title:      importedMeta.title      || file.name.replace(/\.[^.]+$/, ''),
+        context:    importedMeta.context    || `${builtFactors.length} facteurs · ${builtResponses.length} réponse(s)`,
+        difficulty: importedMeta.difficulty || 'débutant',
+        real_data:  importedMeta.real_data  || false,
+        source:     importedMeta.source     || '',
+      });
+      setWelcomeModal(null);
+      setPart(1);
+    } catch (err) {
+      console.error('Import Excel error:', err);
+      setExcelImportError("Erreur de lecture : " + err.message);
+    }
+  };
+
   const exportJSON = () => {
     // Reconstruit les runs depuis la matrice courante
     // Regroupe les lignes qui partagent les mêmes niveaux codés (réplicats)
@@ -1674,7 +2645,168 @@
     a.download = `${editMeta.id || "plan"}.json`;
     a.click();
     URL.revokeObjectURL(url);
-    setEditMode(false);
+  };
+
+  // ── Export CSV ──────────────────────────────────────────────────────────────
+  const exportCSV = () => {
+    const esc = (v) => {
+      const s = String(v ?? '');
+      return s.includes(',') || s.includes('"') || s.includes('\n') ? '"' + s.replace(/"/g,'""') + '"' : s;
+    };
+    const row = (...cells) => cells.map(esc).join(',');
+    const lines = [];
+    lines.push('=== MÉTADONNÉES ===');
+    lines.push(row('Titre', editMeta.title || ''));
+    lines.push(row('ID', editMeta.id || ''));
+    lines.push(row('Contexte', editMeta.context || ''));
+    lines.push(row('Difficulté', editMeta.difficulty || ''));
+    lines.push('');
+    lines.push('=== FACTEURS ===');
+    lines.push(row('ID','Nom','Unité','Type','Niveau bas (-1)','Niveau haut (+1)'));
+    factors.forEach(f => {
+      lines.push(row(
+        f.id, f.name, f.unit || '',
+        f.continuous ? 'Continu' : 'Qualitatif',
+        f.continuous ? f.low.real : (f.low.label || ''),
+        f.continuous ? f.high.real : (f.high.label || ''),
+      ));
+    });
+    lines.push('');
+    lines.push('=== RÉPONSES ===');
+    lines.push(row('ID','Nom','Unité'));
+    responses.forEach(r => lines.push(row(r.id, r.name, r.unit || '')));
+    lines.push('');
+    lines.push('=== MATRICE ===');
+    lines.push(row('Essai', ...factors.map(f => f.id + '_niveau'), ...responses.map(r => r.id)));
+    (matrix || []).forEach((matRow, i) => {
+      lines.push(row(
+        i + 1,
+        ...factors.map(f => matRow.coded[f.id] ?? ''),
+        ...responses.map(r => matRow.responses[r.id] ?? ''),
+      ));
+    });
+    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
+    const url = URL.createObjectURL(blob);
+    const a = document.createElement('a'); a.href = url;
+    a.download = (editMeta.title || editMeta.id || 'plan') + '.csv'; a.click();
+    URL.revokeObjectURL(url);
+  };
+
+  // ── Export Excel — 3 feuilles : Métadonnées / Facteurs+Réponses / Matrice ─────
+  const exportXLSX = async () => {
+    if (!window.XLSX) {
+      await new Promise((resolve, reject) => {
+        const s = document.createElement('script');
+        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
+        s.onload = resolve; s.onerror = reject;
+        document.head.appendChild(s);
+      });
+    }
+    const XLSX = window.XLSX;
+    const toNum = (v) => { if (v === '' || v == null) return ''; const n = Number(v); return isNaN(n) ? String(v) : n; };
+
+    // ── Feuille 0 : Guide ────────────────────────────────────────────────────
+    const wsGuide = XLSX.utils.aoa_to_sheet([
+      ["GUIDE DE REMPLISSAGE — Plan d'expériences BTS Métiers de la Chimie"],
+      [],
+      ["Ce fichier contient 4 feuilles à remplir :"],
+      ["  Métadonnées  (optionnelle)  — Titre, contexte, difficulté"],
+      ["  Facteurs     (obligatoire)  — ID Xi, Nom, Unité, Type, Niveaux bas/haut"],
+      ["  Réponses     (obligatoire)  — ID Yi, Nom, Unité"],
+      ["  Matrice      (obligatoire)  — Essais avec niveaux codés et mesures"],
+      [],
+      ["FEUILLE MÉTADONNÉES"],
+      ["  Titre       : nom de l'expérience  (ex : Optimisation résine X)"],
+      ["  ID          : identifiant court sans espaces  (ex : optim_resine)"],
+      ["  Contexte    : description courte  (ex : 3 facteurs · Rendement %)"],
+      ["  Difficulté  : débutant / intermédiaire / avancé"],
+      ["  Données réelles : Oui ou Non"],
+      [],
+      ["FEUILLE FACTEURS"],
+      ["  ⚠ Ne pas modifier la colonne ID (X1, X2, X3...)"],
+      ["  Nom    : grandeur physique  (ex : Température, pH)"],
+      ["  Unité  : unité de mesure  (ex : °C, min, g/L)"],
+      ["  Type   : Continu ou Qualitatif"],
+      ["  Niveau bas  : valeur réelle pour le niveau −1  (ex : 50 pour 50°C)"],
+      ["  Niveau haut : valeur réelle pour le niveau +1  (ex : 80 pour 80°C)"],
+      ["  Qualitatif  : indiquer les libellés  (ex : Résine A / Résine B)"],
+      [],
+      ["FEUILLE RÉPONSES"],
+      ["  ⚠ Ne pas modifier la colonne ID (Y1, Y2...)"],
+      ["  Nom   : grandeur mesurée  (ex : Rigidité, Rendement)"],
+      ["  Unité : unité de mesure  (ex : MPa, %)"],
+      [],
+      ["FEUILLE MATRICE"],
+      ["  ⚠ Ne pas modifier les noms des colonnes ni des feuilles"],
+      ["  Essai       : numéro de l'essai (1, 2, 3...)"],
+      ["  Xi_niveau   : niveau codé UNIQUEMENT −1, 0 ou +1"],
+      ["    → −1 = niveau bas   +1 = niveau haut   0 = point central"],
+      ["  Yi          : valeur mesurée (laisser vide si essai non réalisé)"],
+      ["  ⚠ Ne PAS mettre les valeurs réelles dans la Matrice"],
+      ["    → Elles sont dans la feuille Facteurs (colonnes Niveau bas/haut)"],
+    ]);
+    wsGuide['!cols'] = [{ wch: 80 }];
+
+    // ── Feuille 1 : Métadonnées ──────────────────────────────────────────────
+    const wsMeta = XLSX.utils.aoa_to_sheet([
+      ["Plan d'expériences — BTS Métiers de la Chimie"],
+      [],
+      ['Titre',      editMeta.title || ''],
+      ['ID',         editMeta.id || ''],
+      ['Contexte',   editMeta.context || ''],
+      ['Difficulté', editMeta.difficulty || ''],
+      ['Données réelles', editMeta.real_data ? 'Oui' : 'Non'],
+      ['Source',     editMeta.source || ''],
+    ]);
+    wsMeta['!cols'] = [{ wch: 16 }, { wch: 40 }];
+
+    // ── Feuille 2 : Facteurs uniquement ─────────────────────────────────────────
+    const factData = [
+      ['ID', 'Nom', 'Unité', 'Type', 'Niveau bas (−1)', 'Niveau haut (+1)'],
+      ...factors.map(f => [
+        f.id, f.name, f.unit || '',
+        f.continuous ? 'Continu' : 'Qualitatif',
+        f.continuous ? toNum(f.low.real) : (f.low.label || ''),
+        f.continuous ? toNum(f.high.real) : (f.high.label || ''),
+      ]),
+    ];
+    const wsFact = XLSX.utils.aoa_to_sheet(factData);
+    wsFact['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 8 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
+
+    // ── Feuille 3 : Matrice ───────────────────────────────────────────────────
+    // En-têtes : Essai | X1_niveau | X2_niveau | ... | Y1 | Y2 | ...
+    const matHeader = [
+      'Essai',
+      ...factors.map(f => `${f.id}_niveau`),
+      ...responses.map(r => r.id),
+    ];
+    const matData = [
+      matHeader,
+      ...(matrix || []).map((row, i) => [
+        i + 1,
+        ...factors.map(f => toNum(row.coded[f.id])),     // −1 / 0 / +1 en nombre
+        ...responses.map(r => toNum(row.responses[r.id])),
+      ]),
+    ];
+    const wsMat = XLSX.utils.aoa_to_sheet(matData);
+    const matColWidths = [{ wch: 7 }, ...factors.map(() => ({ wch: 10 })), ...responses.map(() => ({ wch: 10 }))];
+    wsMat['!cols'] = matColWidths;
+
+    // ── Assembler et télécharger ──────────────────────────────────────────────
+    const wb = XLSX.utils.book_new();
+    // Feuille Réponses
+    const wsResp2 = XLSX.utils.aoa_to_sheet([
+      ['ID', 'Nom', 'Unité'],
+      ...responses.map(r => [r.id, r.name, r.unit || '']),
+    ]);
+    wsResp2['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 10 }];
+
+    XLSX.utils.book_append_sheet(wb, wsGuide, 'Guide');
+    XLSX.utils.book_append_sheet(wb, wsMeta, 'Métadonnées');
+    XLSX.utils.book_append_sheet(wb, wsFact, 'Facteurs');
+    XLSX.utils.book_append_sheet(wb, wsResp2, 'Réponses');
+    XLSX.utils.book_append_sheet(wb, wsMat, 'Matrice');
+    XLSX.writeFile(wb, `${editMeta.title || editMeta.id || 'plan'}.xlsx`);
   };
 
   const goTo = (n) => {
@@ -1707,7 +2839,10 @@
       if (val) f[i].low = { real: 0, coded: -1 }, f[i].high = { real: 1, coded: 1 };
       else f[i].low = { label: "", coded: -1 }, f[i].high = { label: "", coded: 1 };
     }
-    setFactors(f); recompModel(f);
+    setFactors(f);
+    // Ne recalculer le modèle (et ne vider la matrice) que si la structure change
+    // Changer name/unit ne doit pas toucher à la matrice
+    if (key !== "name" && key !== "unit") recompModel(f);
   };
   const updateFactorLevel = (i, side, val) => {
     const f = [...factors];
@@ -1827,160 +2962,218 @@
   };
 
   return (
+    <HelpProvider>
     <div className="max-w-4xl mx-auto px-4 py-6">
 
-      {/* ── BARRE LATÉRALE ── */}
-      {part === 1 && (
-        <Dialog open={sidebarOpen} onClose={setSidebarOpen} className="relative z-50">
-          <DialogBackdrop
-            transition
-            className="fixed inset-0 bg-gray-900/50 transition-opacity duration-300 ease-in-out data-closed:opacity-0"
-          />
-          <div className="fixed inset-0 overflow-hidden">
-            <div className="absolute inset-0 overflow-hidden">
-              <div className="pointer-events-none fixed inset-y-0 left-0 flex max-w-full pr-10">
-                <DialogPanel
-                  transition
-                  className="pointer-events-auto w-72 transform transition duration-300 ease-in-out data-closed:-translate-x-full"
-                >
-                  <div className="flex h-full flex-col bg-white dark:bg-gray-900 shadow-xl overflow-y-auto">
-                    <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200 dark:border-gray-700">
-                      <DialogTitle className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
-                        <BookOpenIcon className="size-4" />
-                        Exemples &amp; nouveau plan
-                      </DialogTitle>
-                      <button onClick={() => setSidebarOpen(false)} className="rounded-md p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
-                        <XMarkIcon className="size-5" />
+      {/* ══════════════════════════════════════════════════════ ÉCRAN D'ACCUEIL */}
+      {part === 0 && (
+        <div className="min-h-[80vh] flex flex-col">
+          {/* En-tête */}
+          <div className="text-center mb-8 mt-4">
+            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">Plans d'expériences</h1>
+            <p className="text-sm text-gray-500 dark:text-gray-400">BTS Métiers de la Chimie — Choisissez comment démarrer</p>
+          </div>
+
+          {/* Grille de cartes */}
+          <div className="flex flex-col gap-6">
+
+            {/* Actions principales */}
+            <div>
+              <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3">Créer ou importer</p>
+              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
+                {/* Nouveau plan */}
+                <button onClick={() => setWelcomeModal('new')}
+                  className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-900/20 p-6 hover:border-indigo-500 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-all text-center group">
+                  <div className="size-12 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center group-hover:bg-indigo-200 dark:group-hover:bg-indigo-900/70 transition-colors">
+                    <PlusIcon className="size-6 text-indigo-600 dark:text-indigo-400" />
+                  </div>
+                  <div>
+                    <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">Nouveau plan</p>
+                    <p className="text-xs text-indigo-500 dark:text-indigo-400 mt-0.5">Définir les facteurs</p>
+                  </div>
+                </button>
+
+                {/* Charger JSON */}
+                <button onClick={() => { setJsonPasteText(''); setJsonImportError(null); setWelcomeModal('json'); }}
+                  className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 p-6 hover:border-emerald-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-all text-center group">
+                  <div className="size-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center group-hover:bg-emerald-200 dark:group-hover:bg-emerald-900/70 transition-colors">
+                    <BookOpenIcon className="size-6 text-emerald-600 dark:text-emerald-400" />
+                  </div>
+                  <div>
+                    <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Importer JSON</p>
+                    <p className="text-xs text-emerald-500 dark:text-emerald-400 mt-0.5">Fichier ou coller le texte</p>
+                  </div>
+                </button>
+
+                {/* Excel/CSV */}
+                <button onClick={() => setWelcomeModal('excel')}
+                  className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-6 hover:border-amber-500 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all text-center group">
+                  <div className="size-12 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center group-hover:bg-amber-200 dark:group-hover:bg-amber-900/70 transition-colors">
+                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-6 text-amber-600 dark:text-amber-400">
+                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
+                    </svg>
+                  </div>
+                  <div>
+                    <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">Importer Excel / CSV</p>
+                    <p className="text-xs text-amber-500 dark:text-amber-400 mt-0.5">Excel, CSV ou modèle</p>
+                  </div>
+                </button>
+              </div>
+            </div>
+
+            {/* Exemples par difficulté */}
+            {["débutant", "intermédiaire", "avancé"].map(diff => {
+              const diffExs = [...EXAMPLE_FILES, ...importedExamples].filter(e => e.difficulty === diff);
+              if (diffExs.length === 0) return null;
+              const diffColors = {
+                "débutant": "text-emerald-600 dark:text-emerald-400",
+                "intermédiaire": "text-amber-600 dark:text-amber-400",
+                "avancé": "text-rose-600 dark:text-rose-400",
+              };
+              const diffBg = {
+                "débutant": "border-emerald-200 dark:border-emerald-800 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20",
+                "intermédiaire": "border-amber-200 dark:border-amber-800 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20",
+                "avancé": "border-rose-200 dark:border-rose-800 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20",
+              };
+              return (
+                <div key={diff}>
+                  <p className={`text-[11px] font-semibold uppercase tracking-widest mb-3 ${diffColors[diff]}`}>
+                    {diff === "débutant" ? "● " : diff === "intermédiaire" ? "●● " : "●●● "}{diff}
+                  </p>
+                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
+                    {diffExs.map(ex => (
+                      <button key={ex.file} onClick={async () => {
+                        try {
+                          const data = ex._data ? ex._data : await fetch(ex.url).then(r => r.json());
+                          setExampleEditData({ ex, data,
+                            title: data.meta?.title || ex.title,
+                            context: data.meta?.context || ex.context,
+                            difficulty: data.meta?.difficulty || ex.difficulty,
+                          });
+                          setWelcomeModal('example');
+                        } catch(e) { console.error(e); }
+                      }}
+                        className={`flex flex-col items-start gap-2 rounded-xl border bg-white dark:bg-gray-900 p-4 transition-all text-left ${diffBg[diff]}`}>
+                        <div className="flex items-start justify-between w-full gap-2">
+                          <p className="text-xs font-semibold text-gray-900 dark:text-white leading-tight">{ex.title}</p>
+                          {ex.real_data && (
+                            <span className="shrink-0 text-[9px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 rounded-full px-1.5 py-0.5">réel</span>
+                          )}
+                          {ex.imported && (
+                            <span className="shrink-0 text-[9px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 rounded-full px-1.5 py-0.5">importé</span>
+                          )}
+                        </div>
+                        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">{ex.context}</p>
+                      </button>
+                    ))}
+                  </div>
+                </div>
+              );
+            })}
+          </div>
+
+          {/* ── MODALS ── */}
+
+          {/* Modal Nouveau plan */}
+          {welcomeModal === 'new' && (
+            <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={() => setWelcomeModal(null)}>
+              <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
+                <div className="flex items-center justify-between mb-5">
+                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">Nouveau plan d'expériences</h2>
+                  <button onClick={() => setWelcomeModal(null)} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
+                    <XMarkIcon className="size-5" />
+                  </button>
+                </div>
+
+                <div className="space-y-4 mb-5">
+                  {/* Métadonnées */}
+                  <div className="rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3 space-y-3">
+                    <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">Informations (optionnelles)</p>
+                    <div>
+                      <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Titre de l'expérience</label>
+                      <input value={newMeta.title} onChange={e => setNewMeta({...newMeta, title: e.target.value})}
+                        placeholder="ex : Optimisation résine X"
+                        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
+                    </div>
+                    <div>
+                      <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Contexte</label>
+                      <input value={newMeta.context} onChange={e => setNewMeta({...newMeta, context: e.target.value})}
+                        placeholder="ex : Étude rigidité selon T et P"
+                        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
+                    </div>
+                    <div>
+                      <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Difficulté</label>
+                      <div className="flex gap-2">
+                        {['débutant','intermédiaire','avancé'].map(d => (
+                          <button key={d} onClick={() => setNewMeta({...newMeta, difficulty: d})}
+                            className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${newMeta.difficulty === d ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-indigo-300 dark:hover:border-indigo-600'}`}>
+                            {d}
+                          </button>
+                        ))}
+                      </div>
+                    </div>
+                  </div>
+
+                  {/* Nombre de facteurs — boutons */}
+                  <div>
+                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">
+                      Nombre de facteurs
+                      {newNbFactors > 6 && <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-semibold">{newNbFactors}</span>}
+                    </label>
+                    <div className="flex gap-1.5 flex-wrap">
+                      {[1,2,3,4,5,6].map(n => (
+                        <button key={n} onClick={() => setNewNbFactors(n)}
+                          className={`size-9 rounded-lg border text-sm font-semibold transition-colors ${newNbFactors === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20'}`}>
+                          {n}
+                        </button>
+                      ))}
+                      <button onClick={() => setNewNbFactors(n => Math.min(n + 1, 12))}
+                        className="px-3 h-9 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-500 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors">
+                        +
                       </button>
                     </div>
-
-                    {/* Import JSON */}
-                    <div className="px-4 pt-4 pb-0">
-                      <label className="w-full flex items-center justify-center gap-2 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2.5 text-sm font-medium text-gray-600 dark:text-gray-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors cursor-pointer">
-                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-4 rotate-180">
-                          <path fillRule="evenodd" d="M10 3a1 1 0 01.707.293l3 3a1 1 0 01-1.414 1.414L11 6.414V12a1 1 0 11-2 0V6.414L7.707 7.707a1 1 0 01-1.414-1.414l3-3A1 1 0 0110 3zm-3.707 9.293a1 1 0 011.414 1.414L10 16.414l2.293-2.293a1 1 0 011.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
-                        </svg>
-                        Importer un JSON
-                        <input
-                          type="file"
-                          accept=".json"
-                          className="sr-only"
-                          onChange={e => { validateAndImport(e.target.files[0]); e.target.value = ""; }}
-                        />
-                      </label>
-                      {importError && (
-                        <div className="mt-2 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 px-3 py-2">
-                          <p className="text-xs font-medium text-red-600 dark:text-red-400 mb-0.5">Format invalide</p>
-                          <p className="text-[11px] text-red-500 dark:text-red-400 leading-relaxed">{importError}</p>
-                        </div>
-                      )}
-                    </div>
-
-                    <div className="px-4 pt-4 pb-2">
-                      <button onClick={resetToNew}
-                        className="w-full flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 px-4 py-3 text-sm font-medium text-gray-600 dark:text-gray-300 hover:border-gray-400 hover:text-gray-800 dark:hover:text-white transition-colors">
-                        <PlusIcon className="size-4" />
-                        Nouveau plan vide
+                    <p className="text-[10px] text-gray-400 mt-1">
+                      → {Math.pow(2, Math.min(newNbFactors, 10)).toLocaleString()} essais minimum (plan 2<sup>{newNbFactors}</sup>)
+                    </p>
+                  </div>
+
+                  {/* Nombre de réponses — boutons */}
+                  <div>
+                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">
+                      Nombre de réponses
+                      {newNbResponses > 4 && <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-semibold">{newNbResponses}</span>}
+                    </label>
+                    <div className="flex gap-1.5 flex-wrap">
+                      {[1,2,3,4].map(n => (
+                        <button key={n} onClick={() => setNewNbResponses(n)}
+                          className={`size-9 rounded-lg border text-sm font-semibold transition-colors ${newNbResponses === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20'}`}>
+                          {n}
+                        </button>
+                      ))}
+                      <button onClick={() => setNewNbResponses(n => Math.min(n + 1, 8))}
+                        className="px-3 h-9 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-500 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors">
+                        +
                       </button>
                     </div>
-
-                    <div className="px-4 py-3">
-                      <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3">Exemples</p>
-                      <div className="flex flex-col gap-2">
-                        {EXAMPLE_FILES.map((ex) => (
-                          <div key={ex.file} className={`rounded-lg border transition-all ${
-                              loadedExampleId === ex.file
-                                ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 dark:border-indigo-400"
-                                : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-500"
-                            }`}>
-                            <button onClick={() => loadExample(ex)} className="w-full text-left px-3 pt-2.5 pb-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-t-lg transition-colors">
-                              <div className="flex items-start justify-between gap-2 mb-1">
-                                <span className="text-xs font-medium text-gray-900 dark:text-white leading-tight">{ex.title}</span>
-                                {ex.real_data && (
-                                  <span className="shrink-0 text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 rounded-full px-1.5 py-0.5">réel</span>
-                                )}
-                              </div>
-                              <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-1.5">{ex.context}</p>
-                              <span className={`inline-block text-[10px] font-semibold rounded-full px-1.5 py-0.5 ${diffBadgeCls[ex.difficulty] || diffBadgeCls["débutant"]}`}>
-                                {ex.difficulty}
-                              </span>
-                            </button>
-                            <div className="border-t border-gray-100 dark:border-gray-700 px-3 py-1.5 flex justify-end">
-                              <button onClick={() => loadForEdit(ex)}
-                                className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
-                                title="Éditer cet exemple">
-                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-3.5">
-                                  <path d="M2.695 14.763l-1.262 3.154a.5.5 0 00.65.65l3.155-1.262a4 4 0 001.343-.885L17.5 5.5a2.121 2.121 0 00-3-3L3.58 13.42a4 4 0 00-.885 1.343z" />
-                                </svg>
-                                Éditer
-                              </button>
-                            </div>
-                          </div>
-                        ))}
-                      </div>
-                    {loadError && (
-                      <div className="mx-4 mt-2 mb-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 px-3 py-2">
-                        <p className="text-xs text-red-600 dark:text-red-400 font-medium mb-0.5">Erreur de chargement</p>
-                        <p className="text-[11px] text-red-500 dark:text-red-400 break-all">{loadError}</p>
-                      </div>
-                    )}
-                    </div>
-
-                    {/* Exemples importés */}
-                    {importedExamples.length > 0 && (
-                      <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800">
-                        <div className="flex items-center justify-between mb-3">
-                          <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400 dark:text-indigo-500">Importés</p>
-                          <button onClick={() => setImportedExamples([])}
-                            className="text-[10px] text-gray-400 hover:text-red-500 transition-colors">
-                            Tout supprimer
-                          </button>
-                        </div>
-                        <div className="flex flex-col gap-2">
-                          {importedExamples.map((ex) => (
-                            <div key={ex.file} className={`rounded-lg border transition-all ${
-                              loadedExampleId === ex.file
-                                ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 dark:border-indigo-400"
-                                : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-500"
-                            }`}>
-                              <button onClick={() => loadExample(ex)} className="w-full text-left px-3 pt-2.5 pb-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-t-lg transition-colors">
-                                <div className="flex items-start justify-between gap-2 mb-1">
-                                  <span className="text-xs font-medium text-gray-900 dark:text-white leading-tight">{ex.title}</span>
-                                  <span className="shrink-0 text-[10px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 rounded-full px-1.5 py-0.5">importé</span>
-                                </div>
-                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-1.5">{ex.context}</p>
-                                <span className={`inline-block text-[10px] font-semibold rounded-full px-1.5 py-0.5 ${diffBadgeCls[ex.difficulty] || diffBadgeCls["débutant"]}`}>
-                                  {ex.difficulty}
-                                </span>
-                              </button>
-                              <div className="border-t border-gray-100 dark:border-gray-700 px-3 py-1.5 flex justify-between items-center">
-                                <button onClick={() => setImportedExamples(prev => prev.filter(e => e.file !== ex.file))}
-                                  className="text-[11px] text-red-400 hover:text-red-600 transition-colors">
-                                  Supprimer
-                                </button>
-                                <button onClick={() => loadForEdit(ex)}
-                                  className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
-                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-3.5">
-                                    <path d="M2.695 14.763l-1.262 3.154a.5.5 0 00.65.65l3.155-1.262a4 4 0 001.343-.885L17.5 5.5a2.121 2.121 0 00-3-3L3.58 13.42a4 4 0 00-.885 1.343z" />
-                                  </svg>
-                                  Éditer
-                                </button>
-                              </div>
-                            </div>
-                          ))}
-                        </div>
-                      </div>
-                    )}
                   </div>
-                </DialogPanel>
+                </div>
+
+                <div className="flex gap-2">
+                  <button onClick={() => setWelcomeModal(null)}
+                    className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
+                    Annuler
+                  </button>
+                  <button onClick={() => createNewPlan(newNbFactors, newNbResponses, newMeta)}
+                    className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors">
+                    Créer →
+                  </button>
+                </div>
               </div>
             </div>
-          </div>
-        </Dialog>
-      )}
-
-      {/* ── STEPPER ── */}
-      <nav aria-label="Progression" className="mb-6">
+          )}
+
+          {/* ── STEPPER ── */}
+      {part > 0 && <nav aria-label="Progression" className="mb-6">
         <ol role="list" className="divide-y divide-gray-300 rounded-md border border-gray-300 md:flex md:divide-y-0 dark:divide-white/15 dark:border-white/15">
           {[
             { n: 1, id: "01", l: "Facteurs & réponses" },
@@ -2028,7 +3221,8 @@
             );
           })}
         </ol>
-      </nav>
+      </nav>}
+
 
       {/* ══════════════════════════════════════════════════════ PARTIE 1 */}
       {part === 1 && (
@@ -2058,17 +3252,132 @@
             </div>
           )}
 
-          <div className="flex items-center justify-between mb-4">
-            <button onClick={() => setSidebarOpen(true)}
+          {/* ── Barre d'actions : Exemple chargé + Nouveau ── */}
+          <div className="flex items-center gap-2 mb-4">
+            {/* Bouton "Exemple chargé" → popup export */}
+            <button onClick={() => setShowExportPopup(true)}
               className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors shadow-sm">
-              <Bars3Icon className="size-4" />
-              {loadedExampleId
-                ? <span>Exemple chargé : <span className="font-medium">{EXAMPLE_FILES.find(e => e.file === loadedExampleId)?.title}</span></span>
-                : "Charger un exemple / Nouveau plan"}
+              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-4 text-gray-400">
+                <path fillRule="evenodd" d="M10 3a1 1 0 01.707.293l3 3a1 1 0 01-1.414 1.414L11 6.414V12a1 1 0 11-2 0V6.414L7.707 7.707a1 1 0 01-1.414-1.414l3-3A1 1 0 0110 3zm-3.707 9.293a1 1 0 011.414 1.414L10 16.414l2.293-2.293a1 1 0 011.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd"/>
+              </svg>
+              <span className="truncate max-w-xs">
+                {loadedExampleId
+                  ? <><span className="text-gray-400 text-xs mr-1">Chargé :</span><span className="font-medium">{[...EXAMPLE_FILES, ...importedExamples].find(e => e.file === loadedExampleId)?.title || loadedExampleId}</span></>
+                  : <span className="text-gray-400">Aucun exemple chargé</span>}
+              </span>
+            </button>
+
+            {/* Bouton "Nouveau" → quitter avec confirmation si données modifiées */}
+            <button
+              onClick={() => {
+                // Détecter si des données ont été saisies (matrice non vide ou facteurs modifiés)
+                const hasData = matrix && matrix.some(r => responses.some(resp => r.responses[resp.id] !== ''));
+                if (hasData || loadedExampleId) {
+                  setShowQuitConfirm(true);
+                } else {
+                  setPart(0);
+                }
+              }}
+              className="flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-50 hover:text-gray-700 dark:hover:bg-gray-700 transition-colors shadow-sm"
+              title="Revenir à l'écran d'accueil"
+            >
+              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-4">
+                <path fillRule="evenodd" d="M9.293 2.293a1 1 0 011.414 0l7 7A1 1 0 0117 11h-1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-3a1 1 0 00-1-1H9a1 1 0 00-1 1v3a1 1 0 01-1 1H5a1 1 0 01-1-1v-6H3a1 1 0 01-.707-1.707l7-7z" clipRule="evenodd"/>
+              </svg>
+              Nouveau
             </button>
           </div>
 
-          {/* Section métadonnées — visible uniquement en mode édition */}
+          {/* ── Popup export (depuis "Exemple chargé") ── */}
+          {showExportPopup && (
+            <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={() => setShowExportPopup(false)}>
+              <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
+                <div className="flex items-center justify-between mb-4">
+                  <p className="text-sm font-semibold text-gray-900 dark:text-white">Sauvegarder le plan</p>
+                  <button onClick={() => setShowExportPopup(false)} className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
+                    <XMarkIcon className="size-5" />
+                  </button>
+                </div>
+                {loadedExampleId && (
+                  <p className="text-xs text-gray-400 mb-4 truncate">
+                    Plan : <span className="text-gray-600 dark:text-gray-300 font-medium">{[...EXAMPLE_FILES, ...importedExamples].find(e => e.file === loadedExampleId)?.title || loadedExampleId}</span>
+                  </p>
+                )}
+                <div className="flex flex-col gap-2">
+                  <button onClick={() => { exportJSON(); setShowExportPopup(false); }}
+                    className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm text-gray-700 dark:text-gray-200 hover:border-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-all">
+                    <div className="size-8 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center">
+                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">JSON</span>
+                    </div>
+                    <div>
+                      <p className="font-medium">Format JSON</p>
+                      <p className="text-xs text-gray-400">Rechargeable dans l'application</p>
+                    </div>
+                  </button>
+
+                  <button onClick={() => { exportCSV(); setShowExportPopup(false); }}
+                    className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm text-gray-700 dark:text-gray-200 hover:border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-all">
+                    <div className="size-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
+                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">CSV</span>
+                    </div>
+                    <div>
+                      <p className="font-medium">Format CSV</p>
+                      <p className="text-xs text-gray-400">Compatible tableurs</p>
+                    </div>
+                  </button>
+                  <button onClick={() => { exportXLSX(); setShowExportPopup(false); }}
+                    className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm text-gray-700 dark:text-gray-200 hover:border-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-all">
+                    <div className="size-8 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
+                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">XLS</span>
+                    </div>
+                    <div>
+                      <p className="font-medium">Format Excel</p>
+                      <p className="text-xs text-gray-400">Vrai format .xlsx (Excel)</p>
+                    </div>
+                  </button>
+                </div>
+              </div>
+            </div>
+          )}
+
+          {/* ── Popup confirmation quitter (depuis "Nouveau") ── */}
+          {showQuitConfirm && (
+            <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-center justify-center p-4" onClick={() => setShowQuitConfirm(false)}>
+              <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
+                <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-6 text-amber-500">
+                    <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd"/>
+                  </svg>
+                </div>
+                <p className="text-base font-semibold text-gray-900 dark:text-white text-center mb-1">Sauvegarder avant de quitter ?</p>
+                <p className="text-xs text-gray-400 text-center mb-5">Vos données seront perdues si vous ne sauvegardez pas.</p>
+                <div className="flex flex-col gap-2 mb-3">
+                  <button onClick={() => { exportJSON(); setShowQuitConfirm(false); setPart(0); }}
+                    className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:border-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-all">
+                    <span className="size-7 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-[9px] font-bold text-indigo-600 dark:text-indigo-400">JSON</span>
+                    Sauvegarder en JSON et quitter
+                  </button>
+
+                  <button onClick={() => { exportCSV(); setShowQuitConfirm(false); setPart(0); }}
+                    className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-all">
+                    <span className="size-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-[9px] font-bold text-emerald-600 dark:text-emerald-400">CSV</span>
+                    Sauvegarder en CSV et quitter
+                  </button>
+                  <button onClick={() => { exportXLSX(); setShowQuitConfirm(false); setPart(0); }}
+                    className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:border-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-all">
+                    <span className="size-7 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center text-[9px] font-bold text-amber-600 dark:text-amber-400">XLS</span>
+                    Sauvegarder en Excel et quitter
+                  </button>
+                </div>
+                <button onClick={() => { setShowQuitConfirm(false); setPart(0); }}
+                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
+                  Quitter sans sauvegarder
+                </button>
+              </div>
+            </div>
+          )}
+
+                    {/* Section métadonnées — visible uniquement en mode édition */}
           {editMode && (
             <div className="bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-700 rounded-xl p-5 mb-4">
               <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-400 dark:text-indigo-500 mb-3">Métadonnées de l'exemple</p>
@@ -2118,7 +3427,7 @@
 
           {/* Facteurs */}
           <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-5 mb-4">
-            <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3">Facteurs</p>
+            <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3 flex items-center gap-2">Facteurs <HelpButton topic="facteurs" size="xs" /></p>
             <div className="overflow-x-auto">
               <table className="w-full text-sm">
                 <thead>
@@ -2577,7 +3886,7 @@
               const atLimit = activeModel.terms.length >= maxTerms;
 
               return (
-                <div className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5 mb-4`}>
+                <div className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border} mb-4`}>
                   {/* Header modèle */}
                   <div className="flex items-center justify-between mb-4 gap-3">
                     <input value={activeModel.name} onChange={e => renameModel(activeModel.id, e.target.value)}
@@ -2598,13 +3907,13 @@
                   </div>
 
                   {/* Presets */}
-                  <div className="flex flex-wrap gap-2 mb-4">
+                  <div className="flex flex-wrap items-center gap-2 mb-4">
+                    <HelpButton topic="modele" size="xs" />
                     {[
                       { id: "linear", label: "Linéaire" },
                       { id: "synergie", label: "Synergie" },
                       { id: "quadratic", label: "Quadratique" },
                       { id: "cubic", label: "Cubique" },
-                      { id: "default", label: "Défaut JSON" },
                     ].map(p => (
                       <button key={p.id} onClick={() => applyPresetTo(activeModel.id, p.id)}
                         className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
@@ -2721,7 +4030,9 @@
       {part === 4 && (() => {
         const contFactors = factors.filter(f => f.continuous);
         const has3D = contFactors.length >= 2;
+        // Mode compact : raccourcis pour les classes (isCompact vient du composant parent)
         const TABS = [
+          { id: "effets_calcul", label: "Calcul des effets" },
           { id: "coefficients", label: "Coefficients" },
           { id: "residus", label: "Résidus" },
           { id: "anova", label: "ANOVA & Validation" },
@@ -2803,7 +4114,7 @@
                 <ChevronDownIcon aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 mr-2 size-5 self-center justify-self-end fill-gray-500 dark:fill-gray-400" />
               </div>
               <div className="hidden sm:block">
-                <nav aria-label="Tabs" className="flex space-x-1">
+                <nav aria-label="Tabs" className="flex items-center space-x-1">
                   {TABS.map(t => (
                     <button key={t.id} onClick={() => setPart4Tab(t.id)}
                       className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
@@ -2814,19 +4125,96 @@
                       {t.label}
                     </button>
                   ))}
+
                 </nav>
               </div>
             </div>
 
+            {/* ── TAB : CALCUL DES EFFETS ── */}
+            {part4Tab === "effets_calcul" && (
+              <div className={cardSpace}>
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-3">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
+                {models.map((m, mi) => {
+                  if (m.id !== activeModelId) return null;
+                  const fit = fits[mi];
+                  const col = modelColors[mi % modelColors.length];
+                  return (
+                    <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
+                      <div className="flex items-center gap-2 mb-4">
+                        <span className={`size-2.5 rounded-full ${col.dot}`} />
+                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
+                          {m.name} — Calcul des effets et interactions
+                        </h3>
+                        <HelpButton topic="effets_calcul" size="xs" className="ml-auto" />
+                      </div>
+                      <EffetsPanel
+                        model={m}
+                        fit={fit}
+                        matrix={matrix}
+                        factors={factors}
+                        responses={responses}
+                        activeResp={activeResp}
+                        col={col}
+                        compact={isCompact}
+                      />
+                    </div>
+                  );
+                })}
+              </div>
+            )}
+
             {/* ── TAB : COEFFICIENTS ── */}
             {part4Tab === "coefficients" && (
-              <div className="space-y-4">
+              <div className={cardSpace}>
+                <div className="flex items-center gap-2 mb-3">
+                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Coefficients estimés</h3>
+                  <HelpButton topic="coefficients" size="xs" />
+                </div>
+
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-3">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
                 {models.map((m, mi) => {
+                  if (m.id !== activeModelId) return null;
                   const fit = fits[mi];
                   const col = modelColors[mi % modelColors.length];
                   const labels = allTermLabels(m.terms);
                   return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
+                    <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
                       <div className="flex items-center gap-2 mb-4">
                         <span className={`size-2.5 rounded-full ${col.dot}`} />
                         <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{m.name}</h3>
@@ -2879,13 +4267,17 @@
             )}
 
             {/* ── TAB : RÉSIDUS ── */}
-            {part4Tab === "residus" && (
-              <div className="space-y-4">
+                        {part4Tab === "residus" && (
+              <div className={cardSpace}>
+                <div className="flex items-center gap-2 mb-3">
+                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Analyse des résidus</h3>
+                  <HelpButton topic="residus" size="xs" />
+                </div>
                 {/* Info points exclus */}
                 {excludedPoints.size > 0 && (
                   <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg px-3 py-2">
                     <span className="text-xs text-amber-700 dark:text-amber-300">
-                      {excludedPoints.size} point(s) exclu(s) du calcul des coefficients.
+                      {excludedPoints.size} point(s) exclu(s) du calcul.
                     </span>
                     <button onClick={() => setExcludedPoints(new Set())}
                       className="text-xs text-amber-600 dark:text-amber-400 hover:underline">
@@ -2893,114 +4285,148 @@
                     </button>
                   </div>
                 )}
-                {models.map((m, mi) => {
+
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-2">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
+
+                {/* Contenu pour le modèle actif */}
+                {(() => {
+                  const mi = models.findIndex(m => m.id === activeModelId);
+                  const m = models[mi];
                   const fit = fits[mi];
                   const col = modelColors[mi % modelColors.length];
                   if (!fit) return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
+                    <div className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
                       <p className="text-sm text-red-500">Calcul impossible — pas assez de points actifs ({validRows.length}) pour {m.terms.length + 1} paramètres.</p>
                     </div>
                   );
-                  const maxResid = Math.max(...fit.residuals.map(Math.abs), 1e-10);
                   const minRequired = Math.max(...models.map(x => x.terms.length)) + 2;
                   return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
-                      <div className="flex items-center gap-2 mb-3">
+                    <div className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
+                      <div className="flex items-center gap-2 mb-4">
                         <span className={`size-2.5 rounded-full ${col.dot}`} />
                         <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{m.name}</h3>
                         <span className="ml-auto text-xs text-gray-400">{activeRows.length} points actifs</span>
                       </div>
-                      {/* Tableau résidus avec scroll et 6 lignes visibles */}
-                      <div className="overflow-x-auto mb-4">
-                        <table className="w-full text-xs" style={{ tableLayout: "fixed" }}>
-                          <thead>
-                            <tr className="border-b border-gray-100 dark:border-gray-800">
-                              <th className="text-center text-[11px] font-medium text-gray-400 pb-2 px-2 w-8">✕</th>
-                              <th className="text-left text-[11px] font-medium text-gray-400 pb-2 px-2 w-8">#</th>
-                              <th className="text-right text-[11px] font-medium text-gray-400 pb-2 px-2">Y mesuré</th>
-                              <th className="text-right text-[11px] font-medium text-gray-400 pb-2 px-2">Ŷ calculé</th>
-                              <th className="text-right text-[11px] font-medium text-gray-400 pb-2 px-2">Résidu</th>
-                              <th className="text-right text-[11px] font-medium text-gray-400 pb-2 px-2">Normé</th>
-                              <th className="px-2 pb-2 text-[11px] font-medium text-gray-400">Barre</th>
-                            </tr>
-                          </thead>
-                        </table>
-                        {/* Corps scrollable */}
-                        <div className="overflow-y-auto" style={{ maxHeight: "calc(6 * 32px)" }}>
-                          <table className="w-full text-xs" style={{ tableLayout: "fixed" }}>
-                            <tbody>
-                              {allValidRows.map(({ row, i: globalIdx }, rowIdx) => {
-                                const isExcluded = excludedPoints.has(globalIdx);
-                                // Find position in activeRows for fit data
-                                const activeIdx = activeRows.findIndex(x => x.i === globalIdx);
-                                const resid = !isExcluded && activeIdx >= 0 ? fit.residuals[activeIdx] : null;
-                                const yHatVal = !isExcluded && activeIdx >= 0 ? fit.yHat[activeIdx] : null;
-                                const normed = resid !== null && fit.MSE > 0 ? resid / Math.sqrt(fit.MSE) : null;
-                                const barPct = resid !== null && maxResid > 0 ? Math.abs(resid) / maxResid * 100 : 0;
-                                const isLarge = normed !== null && Math.abs(normed) > 2;
-                                // Can we exclude this point?
-                                const canExclude = !isExcluded && (allValidRows.length - excludedPoints.size - 1) >= minRequired;
+
+                      {/* Graphe résidus vs Ŷ agrandi */}
+                      <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3">Résidus vs Ŷ — cliquer sur un point pour le détail</p>
+                      <ResidualPlot
+                        yHat={fit.yHat}
+                        residuals={fit.residuals}
+                        MSE={fit.MSE}
+                        globalIndices={activeRows.map(x => x.i)}
+                        allValidRows={activeRows}
+                        onExclude={(gIdx) => toggleExclude(gIdx, Math.max(...models.map(x => x.terms.length)))}
+                        onReinclude={(gIdx) => toggleExclude(gIdx, Math.max(...models.map(x => x.terms.length)))}
+                        excludedGlobalIndices={excludedPoints}
+                        minRequired={minRequired}
+                        color={col.dot}
+                      />
+
+                      {/* Q-Q Plot */}
+                      {fit.residuals.length >= 3 && (
+                        <div className="mt-5 border-t border-gray-100 dark:border-gray-800 pt-4">
+                          <div className="flex items-center gap-2 mb-3">
+                            <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">Q-Q Plot — Normalité des résidus</p>
+                            <HelpButton topic="qqplot" size="xs" />
+                          </div>
+                          <div className="flex flex-col sm:flex-row gap-4 items-start">
+                            <div className="shrink-0"><QQPlotSVG residuals={fit.residuals} MSE={fit.MSE} col={col} /></div>
+                            <div className="flex-1 space-y-2">
+                              {(() => {
+                                const s = fit.MSE > 0 ? Math.sqrt(fit.MSE) : 1;
+                                const normed = fit.residuals.map(r => r / s).sort((a,b) => a - b);
+                                const n = normed.length;
+                                const theoretical = normed.map((_, i) => normalQuantile((i + 1 - 0.375) / (n + 0.25)));
+                                const maxDev = Math.max(...normed.map((v, i) => Math.abs(v - theoretical[i])));
+                                const nAnom = normed.filter((v, i) => Math.abs(v - theoretical[i]) > 0.65).length;
+                                const isNormal = maxDev < 0.65;
                                 return (
-                                  <tr key={globalIdx}
-                                    className={`border-b border-gray-50 dark:border-gray-800/50 last:border-0 transition-colors
-                                      ${isExcluded ? "bg-gray-100 dark:bg-gray-800 opacity-50" : isLarge ? "bg-red-50/40 dark:bg-red-900/10" : ""}`}>
-                                    {/* Checkbox exclusion */}
-                                    <td className="px-2 py-1.5 text-center w-8">
-                                      <input type="checkbox" checked={isExcluded}
-                                        disabled={!isExcluded && !canExclude}
-                                        onChange={() => toggleExclude(globalIdx, Math.max(...models.map(x => x.terms.length)))}
-                                        className="size-3 rounded border-gray-300 text-red-500 focus:ring-red-400 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
-                                        title={!isExcluded && !canExclude ? "Pas assez de points restants" : isExcluded ? "Réinclure ce point" : "Exclure ce point"}
-                                      />
-                                    </td>
-                                    <td className={`px-2 py-1.5 w-8 ${isExcluded ? "text-gray-300 dark:text-gray-600" : "text-gray-400"}`}>{globalIdx + 1}</td>
-                                    <td className={`px-2 py-1.5 text-right font-mono ${isExcluded ? "text-gray-300 dark:text-gray-600 line-through" : "text-gray-700 dark:text-gray-200"}`}>{fmt(allValidRows[rowIdx].y, 3)}</td>
-                                    <td className={`px-2 py-1.5 text-right font-mono ${isExcluded ? "text-gray-300 dark:text-gray-600" : "text-gray-700 dark:text-gray-200"}`}>{yHatVal !== null ? fmt(yHatVal, 3) : "—"}</td>
-                                    <td className={`px-2 py-1.5 text-right font-mono font-semibold ${isExcluded ? "text-gray-300 dark:text-gray-600" : resid !== null && resid >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>
-                                      {resid !== null ? fmt(resid, 3) : "—"}
-                                    </td>
-                                    <td className={`px-2 py-1.5 text-right font-mono ${isExcluded ? "text-gray-300" : isLarge ? "text-red-600 font-bold" : "text-gray-500"}`}>
-                                      {normed !== null ? fmt(normed, 2) : "—"}
-                                    </td>
-                                    <td className="px-2 py-1.5">
-                                      {!isExcluded && resid !== null && (
-                                        <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden w-24">
-                                          <div className={`h-full rounded-full ${resid >= 0 ? "bg-emerald-400" : "bg-red-400"}`}
-                                            style={{ width: `${barPct}%`, marginLeft: resid < 0 ? `${100 - barPct}%` : "0" }} />
-                                        </div>
-                                      )}
-                                    </td>
-                                  </tr>
+                                  <>
+                                    <div className={`rounded-lg px-3 py-2 text-xs ${isNormal ? "bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700" : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700"}`}>
+                                      <p className={`font-semibold mb-1 ${isNormal ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
+                                        {isNormal ? "✓ Normalité probable" : "△ Normalité questionnable"}
+                                      </p>
+                                      <p className={isNormal ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
+                                        {isNormal
+                                          ? "Les points s'alignent sur la droite rouge — hypothèse de normalité respectée."
+                                          : `${nAnom} point(s) s'écarte(nt) de la droite. Distribution peut-être non normale.`}
+                                      </p>
+                                    </div>
+                                    <div className="rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700 px-3 py-2 text-xs text-gray-500 dark:text-gray-400 space-y-1">
+                                      <p className="font-medium text-gray-600 dark:text-gray-300">Comment lire :</p>
+                                      <p>• Points sur la droite rouge → résidus normaux ✓</p>
+                                      <p>• Forme en S → queues épaisses · Courbe → asymétrie</p>
+                                      <p className="text-[10px] text-gray-400 italic">Avec peu d'essais (&lt; 15), indicatif seulement.</p>
+                                    </div>
+                                  </>
                                 );
-                              })}
-                            </tbody>
-                          </table>
+                              })()}
+                            </div>
+                          </div>
                         </div>
-                      </div>
-                      {/* Diagramme résidus vs Ŷ */}
-                      <div className="mt-4">
-                        <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 mb-3">Résidus vs Ŷ</p>
-                        <ResidualPlot yHat={fit.yHat} residuals={fit.residuals} color={col.dot} />
-                      </div>
+                      )}
                     </div>
                   );
-                })}
+                })()}
               </div>
             )}
 
-            {/* ── TAB : ANOVA ── */}
             {part4Tab === "anova" && (
-              <div className="space-y-4">
+              <div className={cardSpace}>
+                <div className="flex items-center gap-2 mb-3">
+                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Analyse de la variance (ANOVA)</h3>
+                  <HelpButton topic="anova" size="xs" />
+                </div>
+
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-3">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
                 {models.map((m, mi) => {
+                  if (m.id !== activeModelId) return null;
                   const fit = fits[mi];
                   const col = modelColors[mi % modelColors.length];
-                  if (!fit) return <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}><p className="text-sm text-red-500">Calcul impossible.</p></div>;
+                  if (!fit) return <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}><p className="text-sm text-red-500">Calcul impossible.</p></div>;
                   const modelOK = fit.pF !== null && fit.pF < 0.05;
                   const R2ok = fit.R2adj > 0.8;
                   const verdict = modelOK && R2ok ? "acceptable" : !modelOK ? "à rejeter" : "insuffisant";
                   const verdictCls = verdict === "acceptable" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : verdict === "à rejeter" ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300";
                   return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
+                    <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
                       <div className="flex items-center gap-2 mb-4">
                         <span className={`size-2.5 rounded-full ${col.dot}`} />
                         <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{m.name}</h3>
@@ -3027,8 +4453,26 @@
                         <table className="w-full text-xs">
                           <thead>
                             <tr className="border-b border-gray-100 dark:border-gray-800">
-                              {["Source", "SC", "dl", "CM", "F", "Prob &gt; F"].map(h => (
-                                <th key={h} className="text-left text-[11px] font-medium text-gray-400 pb-2 px-2">{h}</th>
+                              {[
+                                { label: "Source", help: null },
+                                { label: "SC", help: "Somme des Carrés — mesure la dispersion de chaque source" },
+                                { label: "dl", help: "Degrés de Liberté — nombre de valeurs indépendantes" },
+                                { label: "CM", help: "Carré Moyen = SC/dl — variance estimée" },
+                                { label: "F", help: "Statistique de Fisher = CM_R/CM_E — grand F = bon modèle" },
+                                { label: "Prob > F", help: "p-valeur : < 0.05 → modèle significatif ✓" },
+                              ].map(({ label, help }) => (
+                                <th key={label} className="text-left text-[11px] font-medium text-gray-400 pb-2 px-2">
+                                  <span className="flex items-center gap-1">
+                                    {label}
+                                    {help && (
+                                      <span title={help} className="cursor-help text-gray-300 hover:text-indigo-400 transition-colors">
+                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-3">
+                                          <path fillRule="evenodd" d="M15 8A7 7 0 1 1 1 8a7 7 0 0 1 14 0ZM9 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM6.75 8a.75.75 0 0 0 0 1.5h.75v1.75a.75.75 0 0 0 1.5 0v-2.5A.75.75 0 0 0 8.25 8h-1.5Z" clipRule="evenodd" />
+                                        </svg>
+                                      </span>
+                                    )}
+                                  </span>
+                                </th>
                               ))}
                             </tr>
                           </thead>
@@ -3052,7 +4496,20 @@
                       </div>
                       {/* Verdict détaillé */}
                       <div className={`rounded-lg p-3 ${verdict === "acceptable" ? "bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700" : verdict === "à rejeter" ? "bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700" : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700"}`}>
-                        <p className="text-xs font-medium text-gray-700 dark:text-gray-200 mb-1">Analyse de validation</p>
+                        <div className="flex items-center justify-between mb-2">
+                          <p className="text-xs font-medium text-gray-700 dark:text-gray-200">Analyse de validation</p>
+                          <button
+                            type="button"
+                            onClick={() => setValidationHelpFit({ fit, modelName: m.name })}
+                            className="inline-flex items-center gap-1 text-[10px] text-indigo-500 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors"
+                            title="Aide : comprendre ces calculs avec vos valeurs"
+                          >
+                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-3.5">
+                              <path fillRule="evenodd" d="M15 8A7 7 0 1 1 1 8a7 7 0 0 1 14 0ZM9 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM6.75 8a.75.75 0 0 0 0 1.5h.75v1.75a.75.75 0 0 0 1.5 0v-2.5A.75.75 0 0 0 8.25 8h-1.5Z" clipRule="evenodd"/>
+                            </svg>
+                            Comment sont calculés ces indicateurs ?
+                          </button>
+                        </div>
                         <ul className="text-xs space-y-1">
                           <li className={`flex items-start gap-1.5 ${R2ok ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
                             <span>{R2ok ? "✓" : "△"}</span>
@@ -3067,6 +4524,24 @@
                             <span>Degrés de liberté résidus : {fit.dfE} {fit.dfE < 2 ? "⚠ trop peu pour une analyse fiable" : ""}</span>
                           </li>
                         </ul>
+
+                        {verdict !== "acceptable" && (
+                          <div className="mt-2 pt-2 border-t border-red-200 dark:border-red-800/50 flex items-center justify-between">
+                            <span className="text-[10px] text-red-600 dark:text-red-400 font-medium">
+                              Ce modèle ne peut pas être utilisé en l'état.
+                            </span>
+                            <button
+                              type="button"
+                              onClick={() => setImprovementHelpFit({ fit, verdict, modelName: m.name, modelTerms: m.terms })}
+                              className="inline-flex items-center gap-1.5 text-[10px] font-medium text-white bg-red-500 hover:bg-red-600 dark:bg-red-700 dark:hover:bg-red-600 px-2.5 py-1 rounded-md transition-colors"
+                            >
+                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-3">
+                                <path d="M8 1a.75.75 0 0 1 .75.75V6h4.5a.75.75 0 0 1 0 1.5h-4.5v4.25a.75.75 0 0 1-1.5 0V7.5H2.75a.75.75 0 0 1 0-1.5h4.5V1.75A.75.75 0 0 1 8 1Z"/>
+                              </svg>
+                              Comment améliorer ce modèle ?
+                            </button>
+                          </div>
+                        )}
                       </div>
 
                       {/* Prédiction interactive */}
@@ -3079,11 +4554,36 @@
 
             {/* ── TAB : EFFETS (PARETO) ── */}
             {part4Tab === "effets" && (
-              <div className="space-y-4">
+              <div className={cardSpace}>
+                <div className="flex items-center gap-2 mb-4">
+                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Diagramme de Pareto des effets</h3>
+                  <HelpButton topic="pareto" size="xs" />
+                </div>
+
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-3">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
                 {models.map((m, mi) => {
+                  if (m.id !== activeModelId) return null;
                   const fit = fits[mi];
                   const col = modelColors[mi % modelColors.length];
-                  if (!fit) return <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}><p className="text-sm text-red-500">Calcul impossible.</p></div>;
+                  if (!fit) return <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}><p className="text-sm text-red-500">Calcul impossible.</p></div>;
                   // Effets = |coefficients| sauf constante, triés
                   const effects = m.terms.map((t, i) => ({
                     term: t,
@@ -3094,41 +4594,213 @@
                   })).sort((a, b) => b.absCoeff - a.absCoeff);
                   const maxAbs = effects[0]?.absCoeff || 1;
                   return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
+                    <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
                       <div className="flex items-center gap-2 mb-4">
                         <span className={`size-2.5 rounded-full ${col.dot}`} />
                         <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{m.name} — Diagramme de Pareto des effets</h3>
                       </div>
-                      <div className="space-y-2">
-                        {effects.map((ef, i) => {
-                          const barPct = maxAbs > 0 ? ef.absCoeff / maxAbs * 100 : 0;
-                          const isSignif = ef.p !== null && ef.p < 0.05;
-                          const isPos = ef.coeff >= 0;
-                          return (
-                            <div key={ef.term} className="flex items-center gap-3">
-                              <span className="w-20 text-right text-xs font-mono text-gray-500 dark:text-gray-400 shrink-0">{ef.label}</span>
-                              <div className="flex-1 h-6 bg-gray-100 dark:bg-gray-800 rounded overflow-hidden relative">
-                                <div
-                                  className={`h-full rounded transition-all ${isSignif ? (isPos ? "bg-indigo-500" : "bg-red-400") : (isPos ? "bg-indigo-200 dark:bg-indigo-800" : "bg-red-200 dark:bg-red-900")}`}
-                                  style={{ width: `${barPct}%` }}
-                                />
-                                <span className="absolute inset-y-0 right-2 flex items-center text-[11px] font-mono font-semibold text-gray-600 dark:text-gray-300">
-                                  {fmt(ef.coeff, 4)}
-                                </span>
+                      {/* ── Diagramme de Pareto ── */}
+                      {(() => {
+                        const seMean = fit.seCoeffs?.slice(1).length > 0
+                          ? fit.seCoeffs.slice(1).reduce((s,v)=>s+v,0) / fit.seCoeffs.slice(1).length
+                          : null;
+                        const tCrit = fit.dfE >= 1 ? tCritical(fit.dfE) : null;
+                        const threshold = tCrit && seMean ? tCrit * seMean : null;
+                        const thresholdPct = threshold && maxAbs > 0 ? (threshold / maxAbs) * 100 : null;
+                        const thresholdVisible = thresholdPct !== null && thresholdPct <= 100;
+
+                        const allNS = effects.every(ef => ef.p === null || ef.p >= 0.05);
+
+                        return (
+                          <div className="space-y-1">
+                            {/* Bandeau "tout gris" */}
+                            {allNS && (
+                              <div className="flex items-start gap-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 px-4 py-3 mb-3">
+                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="size-5 text-amber-500 shrink-0 mt-0.5">
+                                  <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd"/>
+                                </svg>
+                                <div className="flex-1 min-w-0">
+                                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-1">
+                                    Aucun terme significatif — toutes les barres sont grises
+                                  </p>
+                                  <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
+                                    {fit.dfE < 2
+                                      ? `Le modèle a trop de termes (dfE = ${fit.dfE}). Le test de Student ne peut pas détecter de significativité. → Réduire le nombre de termes dans la Partie 3.`
+                                      : `Aucun facteur ni interaction n'a d'effet statistiquement significatif sur la réponse (tous p ≥ 0.05). Le phénomène mesuré n'est peut-être pas bien capturé par les facteurs choisis, ou la variabilité expérimentale est trop grande.`}
+                                  </p>
+                                  <div className="flex flex-wrap gap-2 mt-2">
+                                    {fit.dfE < 2 && (
+                                      <span className="inline-flex items-center gap-1 text-[10px] bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full">
+                                        → Partie 3 : choisir Linéaire ou Synergie
+                                      </span>
+                                    )}
+                                    {fit.dfE >= 2 && (
+                                      <>
+                                        <span className="inline-flex items-center gap-1 text-[10px] bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full">
+                                          → Vérifier la saisie des réponses
+                                        </span>
+                                        <span className="inline-flex items-center gap-1 text-[10px] bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full">
+                                          → Vérifier le choix des facteurs
+                                        </span>
+                                        <span className="inline-flex items-center gap-1 text-[10px] bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full">
+                                          → Voir onglet Résidus
+                                        </span>
+                                      </>
+                                    )}
+                                  </div>
+                                </div>
                               </div>
-                              <span className={`w-12 text-[11px] font-mono text-right shrink-0 ${isSignif ? "text-indigo-600 dark:text-indigo-300 font-semibold" : "text-gray-400"}`}>
-                                {fmtP(ef.p)}
-                              </span>
-                              <span className="w-6 text-amber-500 font-bold text-xs shrink-0">{sigStars(ef.p)}</span>
+                            )}
+
+                            {/* Barres */}
+                            {effects.map((ef) => {
+                              const barPct  = maxAbs > 0 ? (ef.absCoeff / maxAbs) * 100 : 0;
+                              const isSignif = ef.p !== null && ef.p < 0.05;
+                              const isNS     = !isSignif;
+                              const isInteractionTerm = factors.filter(f => ef.term.includes(f.id)).length > 1;
+                              const pFmt = ef.p !== null ? (ef.p < 0.001 ? "<0.001" : ef.p.toFixed(3)) : "—";
+                              const helpMsg = isInteractionTerm
+                                ? `L'interaction ${ef.label} n'est pas significative (p = ${pFmt} ≥ 0.05). L'effet combiné de ces facteurs n'est pas démontrable avec les données actuelles. Elle peut être retirée du modèle.`
+                                : `${ef.label} n'est pas significatif (p = ${pFmt} ≥ 0.05). Ce facteur n'a pas d'influence statistiquement démontrable sur la réponse dans les conditions étudiées. Il peut être retiré du modèle pour gagner des degrés de liberté.`;
+
+                              return (
+                                <div key={ef.term} className="flex items-center gap-2">
+                                  <span className={`text-[11px] font-mono w-20 truncate text-right shrink-0 ${
+                                    isSignif ? "text-gray-600 dark:text-gray-300" : "text-gray-400 dark:text-gray-500"
+                                  }`}>
+                                    {ef.label}
+                                  </span>
+                                  <div className="flex-1 relative h-5 bg-gray-100 dark:bg-gray-800 rounded overflow-visible">
+                                    <div
+                                      className={`absolute left-0 top-0 h-full rounded transition-all ${
+                                        isSignif
+                                          ? (ef.coeff >= 0 ? "bg-indigo-500" : "bg-indigo-400")
+                                          : "bg-gray-300 dark:bg-gray-600"
+                                      }`}
+                                      style={{ width: `${barPct}%` }}
+                                    />
+                                    {thresholdVisible && (
+                                      <div
+                                        className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10"
+                                        style={{ left: `${thresholdPct}%` }}
+                                        title={`Seuil p=0.05 : |b| = ${threshold.toFixed(3)}`}
+                                      />
+                                    )}
+                                  </div>
+                                  <span className={`text-[10px] font-mono w-14 text-right shrink-0 ${
+                                    isSignif ? "text-gray-500" : "text-gray-300 dark:text-gray-600"
+                                  }`}>
+                                    {ef.absCoeff.toFixed(3)}
+                                  </span>
+                                  {ef.p !== null && (
+                                    <span className={`text-[10px] font-mono w-12 text-right shrink-0 ${
+                                      isSignif ? "text-indigo-600 dark:text-indigo-300 font-semibold" : "text-gray-400"
+                                    }`}>
+                                      {pFmt}
+                                    </span>
+                                  )}
+                                  {isNS && (
+                                    <button
+                                      type="button"
+                                      title={helpMsg}
+                                      className="shrink-0 size-4 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
+                                      onClick={() => setNsTermHelp({ term: ef.term, label: ef.label, p: ef.p, coeff: ef.coeff, isInteraction: isInteractionTerm, dfE: fit.dfE, se: fit.seCoeffs?.[m.terms.indexOf(ef.term)+1] })}
+                                    >
+                                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-3">
+                                        <path fillRule="evenodd" d="M15 8A7 7 0 1 1 1 8a7 7 0 0 1 14 0ZM9 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM6.75 8a.75.75 0 0 0 0 1.5h.75v1.75a.75.75 0 0 0 1.5 0v-2.5A.75.75 0 0 0 8.25 8h-1.5Z" clipRule="evenodd"/>
+                                      </svg>
+                                    </button>
+                                  )}
+                                  {/* Bouton supprimer ce terme du modèle */}
+                                  <button
+                                    type="button"
+                                    title={`Retirer ${ef.label} du modèle`}
+                                    className="shrink-0 size-4 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 hover:bg-red-100 dark:hover:bg-red-900/30 hover:text-red-500 dark:hover:text-red-400 transition-colors"
+                                    onClick={() => {
+                                      const terms = m.terms.filter(t => t !== ef.term);
+                                      setModels(ms => ms.map(mx => mx.id === m.id ? { ...mx, terms, preset: "custom" } : mx));
+                                    }}
+                                  >
+                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-3">
+                                      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/>
+                                    </svg>
+                                  </button>
+                                </div>
+                              );
+                            })}
+
+                            {/* Zone d'ajout de termes au modèle */}
+                            {(() => {
+                              const nRunsLocal = matrix ? matrix.length : 0;
+                              const maxTermsLocal = nRunsLocal - 1;
+                              // Proposer uniquement les termes pertinents pour un plan factoriel :
+                              // effets principaux (ordre 1) + interactions 2 à 2 (ordre 2, sans quadratiques purs)
+                              const allPossible = getAllPossibleTerms(factors).filter(t => {
+                                if (isQuadPure(t, factors)) return false; // pas de X²
+                                const order = factors.filter(f => t.includes(f.id)).length;
+                                return order <= 2; // linéaires + interactions 2à2 seulement
+                              });
+                              const available = allPossible.filter(t => !m.terms.includes(t));
+                              const atLimit = m.terms.length >= maxTermsLocal;
+                              if (available.length === 0) return null;
+                              return (
+                                <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
+                                  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-2">
+                                    Ajouter un terme au modèle
+                                    {atLimit && <span className="ml-2 text-amber-500 normal-case font-normal">(limite atteinte : {nRunsLocal} essais → max {maxTermsLocal} termes)</span>}
+                                  </p>
+                                  <div className="flex flex-wrap gap-1.5">
+                                    {available.map(t => {
+                                      const tLabel = termLabel(t);
+                                      const disabled = atLimit;
+                                      return (
+                                        <button
+                                          key={t}
+                                          type="button"
+                                          disabled={disabled}
+                                          title={disabled ? "Limite atteinte" : `Ajouter ${tLabel} au modèle`}
+                                          onClick={() => {
+                                            if (disabled) return;
+                                            setModels(ms => ms.map(mx => mx.id === m.id ? { ...mx, terms: [...mx.terms, t], preset: "custom" } : mx));
+                                          }}
+                                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono transition-colors ${
+                                            disabled
+                                              ? "border-gray-100 dark:border-gray-800 text-gray-300 dark:text-gray-700 cursor-not-allowed"
+                                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
+                                          }`}
+                                        >
+                                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-3">
+                                            <path d="M8.75 3.75a.75.75 0 0 0-1.5 0v3.5h-3.5a.75.75 0 0 0 0 1.5h3.5v3.5a.75.75 0 0 0 1.5 0v-3.5h3.5a.75.75 0 0 0 0-1.5h-3.5v-3.5Z"/>
+                                          </svg>
+                                          {tLabel}
+                                        </button>
+                                      );
+                                    })}
+                                  </div>
+                                </div>
+                              );
+                            })()}
+
+                            {/* Légende */}
+                            <div className="mt-3 pt-2 border-t border-gray-100 dark:border-gray-800 space-y-1">
+                              {thresholdVisible ? (
+                                <p className="text-[10px] text-gray-500 flex items-center gap-1">
+                                  <span className="inline-block w-3 border-t-2 border-red-500"/>
+                                  Seuil p = 0.05 : |b| = {threshold.toFixed(3)} (t = {tCrit?.toFixed(2)}, dfE = {fit.dfE})
+                                </p>
+                              ) : threshold ? (
+                                <p className="text-[10px] text-amber-600 dark:text-amber-400">
+                                  ⚠ Seuil p = 0.05 hors graphe ({threshold.toFixed(3)}) — dfE = {fit.dfE}, modèle sur-paramétré
+                                </p>
+                              ) : null}
+                              <p className="text-[10px] text-gray-400">
+                                Barres <span className="text-indigo-500">bleues</span> = significatifs (p &lt; 0.05) ·
+                                Barres <span className="text-gray-400">grises</span> = non significatifs · Le bouton ? donne des explications
+                              </p>
                             </div>
-                          );
-                        })}
-                      </div>
-                      <div className="mt-3 flex gap-4 text-[10px] text-gray-400">
-                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-indigo-500" /> Positif significatif (p&lt;0.05)</span>
-                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-red-400" /> Négatif significatif</span>
-                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-indigo-200 dark:bg-indigo-800" /> Non significatif</span>
-                      </div>
+                          </div>
+                        );
+                      })()}
                     </div>
                   );
                 })}
@@ -3137,14 +4809,39 @@
 
             {/* ── TAB : ISORÉPONSES ── */}
             {part4Tab === "isoresponse" && (
-              <div className="space-y-4">
+              <div className={cardSpace}>
+                <div className="flex items-center gap-2 mb-4">
+                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Courbes isoréponses</h3>
+                  <HelpButton topic="isoreponse" size="xs" />
+                </div>
+
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-3">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
                 {models.map((m, mi) => {
+                  if (m.id !== activeModelId) return null;
                   const fit = fits[mi];
                   const col = modelColors[mi % modelColors.length];
-                  if (!fit) return <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}><p className="text-sm text-red-500">Calcul impossible.</p></div>;
+                  if (!fit) return <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}><p className="text-sm text-red-500">Calcul impossible.</p></div>;
                   const contFactors = factors.filter(f => f.continuous);
                   if (contFactors.length < 2) return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
+                    <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
                       <p className="text-sm text-gray-500">Les courbes isoréponses nécessitent au moins 2 facteurs continus.</p>
                     </div>
                   );
@@ -3157,16 +4854,42 @@
 
             {/* ── TAB : SURFACE 3D ── */}
             {part4Tab === "iso3d" && has3D && (
-              <div className="space-y-4">
+              <div className={cardSpace}>
+                {/* ── Tabs par modèle ── */}
+                {models.length > 1 && (
+                  <div className="flex gap-1 flex-wrap mb-3">
+                    {models.map((m, mi) => {
+                      const col = modelColors[mi % modelColors.length];
+                      return (
+                        <button key={m.id} onClick={() => setActiveModelId(m.id)}
+                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
+                            m.id === activeModelId
+                              ? `${col.border} ${col.bg} ${col.text}`
+                              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300"
+                          }`}>
+                          <span className={`size-2 rounded-full ${col.dot}`} />
+                          {m.name}
+                        </button>
+                      );
+                    })}
+                  </div>
+                )}
                 {models.map((m, mi) => {
+                  if (m.id !== activeModelId) return null;
                   const fit = fits[mi];
                   const col = modelColors[mi % modelColors.length];
-                  if (!fit) return (
-                    <div key={m.id} className={`bg-white dark:bg-gray-900 border-2 ${col.border} rounded-xl p-5`}>
-                      <p className="text-sm text-red-500">Calcul impossible.</p>
+                  return (
+                    <div key={m.id} className={`bg-white dark:bg-gray-900 ${cardCls} ${col.border}`}>
+                      <div className="flex items-center gap-2 mb-4">
+                        <span className={`size-2.5 rounded-full ${col.dot}`} />
+                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
+                          {m.name} — Surface de réponse 3D
+                        </h3>
+                        <HelpButton topic="isoreponse" size="xs" className="ml-auto" />
+                      </div>
+                      <Surface3D model={m} fit={fit} factors={factors} col={col} response={activeResp} />
                     </div>
                   );
-                  return <Surface3DPanel key={m.id} model={m} fit={fit} factors={factors} col={col} />;
                 })}
               </div>
             )}
@@ -3196,6 +4919,353 @@
           </>
         );
       })()}
+
+      {/* ── Panneau d'aide ANOVA avec valeurs calculées ── */}
+      {validationHelpFit && (() => {
+        const { fit, modelName } = validationHelpFit;
+        const f4 = v => v != null ? (+v).toFixed(4) : "—";
+        const f2 = v => v != null ? (+v).toFixed(2) : "—";
+        const fp = v => v == null ? "—" : v < 0.001 ? "<0.001" : (+v).toFixed(3);
+        return (
+          <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-end sm:items-center justify-center p-4"
+               onClick={() => setValidationHelpFit(null)}>
+            <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto"
+                 onClick={e => e.stopPropagation()}>
+              <div className="sticky top-0 bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-100 dark:border-indigo-900 px-5 py-4 flex items-center gap-3">
+                <div className="size-9 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5 text-indigo-600 dark:text-indigo-400">
+                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 15.75V18m-7.5-6.75h.008v.008H8.25v-.008zm0 2.25h.008v.008H8.25V13.5zm0 2.25h.008v.008H8.25v-.008zm0 2.25h.008v.008H8.25V18zm2.498-6.75h.007v.008h-.007v-.008zm0 2.25h.007v.008h-.007V13.5zm0 2.25h.007v.008h-.007v-.008zm0 2.25h.007v.008h-.007V18z" />
+                  </svg>
+                </div>
+                <div className="flex-1">
+                  <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400 mb-0.5">Aide pédagogique — {modelName}</p>
+                  <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Comment sont calculés ces indicateurs ?</h2>
+                </div>
+                <button onClick={() => setValidationHelpFit(null)}
+                  className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
+                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
+                  </svg>
+                </button>
+              </div>
+
+              <div className="px-5 py-4 space-y-4 text-xs">
+                <div className="rounded-xl border border-blue-200 dark:border-blue-900 overflow-hidden">
+                  <div className="bg-blue-50 dark:bg-blue-900/30 px-4 py-2 font-semibold text-blue-800 dark:text-blue-300 text-sm">
+                    R² — Coefficient de détermination
+                  </div>
+                  <div className="px-4 py-3 space-y-2">
+                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 font-mono text-indigo-700 dark:text-indigo-300">
+                      R² = SC_R / SC_T = {f4(fit.SSR)} / {f4(fit.SST)} = <span className="font-bold">{f4(fit.R2)}</span>
+                    </div>
+                    <p className="text-gray-500 dark:text-gray-400">
+                      Fraction de la variabilité totale expliquée par le modèle.
+                      Un R² de {f4(fit.R2)} signifie que le modèle explique {(fit.R2*100).toFixed(1)} % de la variabilité observée.
+                    </p>
+                  </div>
+                </div>
+
+                <div className="rounded-xl border border-blue-200 dark:border-blue-900 overflow-hidden">
+                  <div className="bg-blue-50 dark:bg-blue-900/30 px-4 py-2 font-semibold text-blue-800 dark:text-blue-300 text-sm">
+                    R² ajusté — Ajustement pénalisé
+                  </div>
+                  <div className="px-4 py-3 space-y-2">
+                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 font-mono text-indigo-700 dark:text-indigo-300 text-[11px]">
+                      R²_adj = 1 − (SC_E/dl_E) / (SC_T/dl_T)<br/>
+                      = 1 − ({f4(fit.SSE)}/{fit.dfE}) / ({f4(fit.SST)}/{fit.n-1})<br/>
+                      = 1 − {f4(fit.MSE)} / {f4(fit.SST/(fit.n-1))}<br/>
+                      = <span className="font-bold">{f4(fit.R2adj)}</span>
+                      {fit.R2adj < 0.8 ? " ← insuffisant (< 0.8)" : " ← bon (≥ 0.8)"}
+                    </div>
+                    <p className="text-gray-500 dark:text-gray-400">
+                      Contrairement à R², il pénalise les termes inutiles. Préférer R² ajusté pour comparer des modèles.
+                    </p>
+                  </div>
+                </div>
+
+                <div className="rounded-xl border border-blue-200 dark:border-blue-900 overflow-hidden">
+                  <div className="bg-blue-50 dark:bg-blue-900/30 px-4 py-2 font-semibold text-blue-800 dark:text-blue-300 text-sm">
+                    F — Statistique de Fisher
+                  </div>
+                  <div className="px-4 py-3 space-y-2">
+                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 font-mono text-indigo-700 dark:text-indigo-300 text-[11px]">
+                      CM_R = SC_R / dl_R = {f4(fit.SSR)} / {fit.dfR} = {f4(fit.MSR)}<br/>
+                      CM_E = SC_E / dl_E = {f4(fit.SSE)} / {fit.dfE} = {f4(fit.MSE)}<br/>
+                      F = CM_R / CM_E = {f4(fit.MSR)} / {f4(fit.MSE)} = <span className="font-bold">{f2(fit.Fstat)}</span>
+                      {fit.Fstat < 1 ? " ← résidus > régression !" : fit.Fstat < 4 ? " ← faible" : " ← bon (> 4)"}
+                    </div>
+                    <p className="text-gray-500 dark:text-gray-400">
+                      F compare la variance expliquée et la variance résiduelle.
+                      Un F {fit.Fstat >= 4 ? "élevé (" + f2(fit.Fstat) + " > 4) → bon modèle." : "faible (" + f2(fit.Fstat) + " < 4) → le modèle n'explique pas mieux que le hasard."}
+                    </p>
+                  </div>
+                </div>
+
+                <div className="rounded-xl border border-blue-200 dark:border-blue-900 overflow-hidden">
+                  <div className="bg-blue-50 dark:bg-blue-900/30 px-4 py-2 font-semibold text-blue-800 dark:text-blue-300 text-sm">
+                    Prob &gt; F — p-valeur du modèle
+                  </div>
+                  <div className="px-4 py-3 space-y-2">
+                    <div className={`rounded-lg p-3 font-mono text-[11px] ${
+                      fit.pF < 0.05
+                        ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300"
+                        : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
+                    }`}>
+                      Prob &gt; F = {fp(fit.pF)}
+                      {fit.pF < 0.05
+                        ? " ← modèle significatif ✓ (< 0.05)"
+                        : " ← modèle non significatif ✗ (≥ 0.05)"}
+                    </div>
+                    <p className="text-gray-500 dark:text-gray-400">
+                      Probabilité d'observer un F aussi grand par hasard si le modèle n'avait aucun effet.
+                      {fit.pF < 0.05
+                        ? ` Ici ${fp(fit.pF)} < 0.05 → moins de 5 % de chance que ce soit dû au hasard.`
+                        : ` Ici ${fp(fit.pF)} ≥ 0.05 → probabilité trop élevée, le modèle n'est pas fiable.`}
+                    </p>
+                  </div>
+                </div>
+
+                {fit.dfE < 3 && (
+                  <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
+                    <p className="font-semibold text-amber-700 dark:text-amber-300 mb-1">
+                      ⚠ Degrés de liberté résidus = {fit.dfE}
+                    </p>
+                    <p className="text-amber-600 dark:text-amber-400">
+                      dl_E = n − p − 1 = {fit.n} − {fit.p-1} − 1 = {fit.dfE}.
+                      Avec aussi peu de degrés de liberté, tous les tests statistiques sont peu fiables.
+                      Il faut au minimum 3–5 degrés de liberté résiduels.
+                    </p>
+                  </div>
+                )}
+              </div>
+
+              <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 text-center text-[10px] text-gray-400">
+                Basé sur le référentiel BTS Métiers de la Chimie — Plans d'expériences
+              </div>
+            </div>
+          </div>
+        );
+      })()}
+
+      {/* ── Panneau "Comment améliorer ce modèle ?" ── */}
+      {improvementHelpFit && (() => {
+        const { fit, modelName, modelTerms } = improvementHelpFit;
+        const nsTerms = modelTerms.filter((_, i) => {
+          const p = fit.pCoeffs?.[i + 1];
+          return p != null && p >= 0.05;
+        });
+        const dfTooLow   = fit.dfE < 3;
+        const probTooHigh = fit.pF == null || fit.pF >= 0.05;
+        const r2TooLow   = fit.R2adj < 0.8;
+        const fTooLow    = fit.Fstat < 1;
+        const fp = v => v == null ? "—" : v < 0.001 ? "<0.001" : (+v).toFixed(3);
+
+        return (
+          <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-end sm:items-center justify-center p-4"
+               onClick={() => setImprovementHelpFit(null)}>
+            <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto"
+                 onClick={e => e.stopPropagation()}>
+              <div className="sticky top-0 bg-red-50 dark:bg-red-950/60 border-b border-red-100 dark:border-red-900 px-5 py-4 flex items-center gap-3">
+                <div className="size-9 rounded-lg bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5 text-red-600 dark:text-red-400">
+                    <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 004.486-6.336l-3.276 3.277a3.004 3.004 0 01-2.25-2.25l3.276-3.276a4.5 4.5 0 00-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085" />
+                  </svg>
+                </div>
+                <div className="flex-1">
+                  <p className="text-[10px] font-semibold uppercase tracking-widest text-red-400 mb-0.5">Diagnostic — {modelName}</p>
+                  <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Comment améliorer ce modèle ?</h2>
+                </div>
+                <button onClick={() => setImprovementHelpFit(null)}
+                  className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
+                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
+                  </svg>
+                </button>
+              </div>
+
+              <div className="px-5 py-4 space-y-3 text-xs">
+                <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3">
+                  <p className="font-semibold text-red-700 dark:text-red-300 mb-2">Problèmes détectés :</p>
+                  <ul className="space-y-1 text-red-600 dark:text-red-400">
+                    {dfTooLow    && <li>✗ dl résidus = {fit.dfE} (trop faible — minimum recommandé : 3)</li>}
+                    {probTooHigh && <li>✗ Prob &gt; F = {fp(fit.pF)} (≥ 0.05 → modèle non significatif)</li>}
+                    {r2TooLow    && <li>✗ R² ajusté = {(+fit.R2adj).toFixed(3)} (&lt; 0.8 → ajustement insuffisant)</li>}
+                    {fTooLow     && <li>✗ F = {(+fit.Fstat).toFixed(2)} (&lt; 1 → résidus &gt; régression)</li>}
+                    {nsTerms.length > 0 && <li>△ {nsTerms.length} terme(s) non significatif(s) : {nsTerms.join(", ")}</li>}
+                  </ul>
+                </div>
+
+                <p className="font-semibold text-gray-700 dark:text-gray-200">Pistes d'amélioration :</p>
+
+                {dfTooLow && (
+                  <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
+                    <p className="font-semibold text-amber-700 dark:text-amber-300 mb-1">1. Réduire le nombre de termes</p>
+                    <p className="text-amber-600 dark:text-amber-400 mb-2">
+                      Avec {fit.n} essais et {fit.p - 1} termes, dl_E = {fit.dfE} seulement.
+                      En retirant {Math.max(0, 3 - fit.dfE)} terme(s), dl_E atteindrait {fit.dfE + Math.max(0, 3 - fit.dfE)} → tests fiables.
+                    </p>
+                    <p className="text-amber-600 dark:text-amber-400">
+                      → Aller dans <strong>Partie 3</strong> → choisir un modèle avec moins de termes
+                      (ex: passer de Quadratique à Synergie, ou supprimer les termes les moins significatifs du Pareto).
+                    </p>
+                  </div>
+                )}
+
+                {nsTerms.length > 0 && (
+                  <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
+                    <p className="font-semibold text-amber-700 dark:text-amber-300 mb-1">
+                      2. Supprimer les termes non significatifs
+                    </p>
+                    <p className="text-amber-600 dark:text-amber-400 mb-1">
+                      Termes dont Prob &gt; |t| ≥ 0.05 : <span className="font-mono">{nsTerms.join(", ")}</span>
+                    </p>
+                    <p className="text-amber-600 dark:text-amber-400">
+                      → Ces termes n'apportent pas d'information significative. Les retirer libère des dl pour les résidus
+                      et améliore F et R² ajusté.
+                    </p>
+                  </div>
+                )}
+
+                {r2TooLow && !dfTooLow && (
+                  <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 px-4 py-3">
+                    <p className="font-semibold text-blue-700 dark:text-blue-300 mb-1">3. Ajouter des termes de courbure</p>
+                    <p className="text-blue-600 dark:text-blue-400">
+                      R² ajusté faible ({(+fit.R2adj).toFixed(3)}) avec des degrés de liberté suffisants suggère que
+                      le modèle est trop simple. Essayer un modèle avec des termes quadratiques (X²) si des points
+                      centraux sont disponibles.
+                    </p>
+                  </div>
+                )}
+
+                {!dfTooLow && !r2TooLow && probTooHigh && (
+                  <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 px-4 py-3">
+                    <p className="font-semibold text-blue-700 dark:text-blue-300 mb-1">3. Vérifier les données</p>
+                    <p className="text-blue-600 dark:text-blue-400">
+                      Avec R² ajusté = {(+fit.R2adj).toFixed(3)} et Prob &gt; F = {fp(fit.pF)}, la variabilité
+                      expérimentale est peut-être trop grande. Vérifier :
+                    </p>
+                    <ul className="mt-1 space-y-0.5 text-blue-600 dark:text-blue-400 ml-3">
+                      <li>• Saisie correcte des valeurs de réponse</li>
+                      <li>• Absence de valeurs aberrantes (voir onglet Résidus)</li>
+                      <li>• Répétabilité des essais (points centraux)</li>
+                    </ul>
+                  </div>
+                )}
+
+                <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/20 px-4 py-3">
+                  <p className="font-semibold text-indigo-700 dark:text-indigo-300 mb-1">Rappel : règle de décision</p>
+                  <ul className="space-y-0.5 text-indigo-600 dark:text-indigo-400">
+                    <li>✓ Prob &gt; F &lt; 0.05 → modèle significatif</li>
+                    <li>✓ R² ajusté ≥ 0.80 → bon ajustement</li>
+                    <li>✓ dl résidus ≥ 3 → tests fiables</li>
+                    <li>✓ Résidus bien répartis (voir onglet Résidus)</li>
+                  </ul>
+                </div>
+              </div>
+
+              <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 text-center text-[10px] text-gray-400">
+                Basé sur le référentiel BTS Métiers de la Chimie — Plans d'expériences
+              </div>
+            </div>
+          </div>
+        );
+      })()}
+
+      {/* ── Aide sur terme non significatif ── */}
+      {nsTermHelp && (() => {
+        const { label, p, coeff, isInteraction, dfE, se } = nsTermHelp;
+        const pFmt = p !== null ? (p < 0.001 ? "<0.001" : p.toFixed(3)) : "—";
+        const tStat = se > 0 ? (coeff / se).toFixed(3) : "—";
+
+        return (
+          <div className="fixed inset-0 z-50 bg-black/30 dark:bg-black/50 flex items-end sm:items-center justify-center p-4"
+               onClick={() => setNsTermHelp(null)}>
+            <div className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-md max-h-[80vh] overflow-y-auto"
+                 onClick={e => e.stopPropagation()}>
+              <div className="sticky top-0 bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center gap-3">
+                <div className="size-9 rounded-lg bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5 text-gray-500 dark:text-gray-300">
+                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z"/>
+                  </svg>
+                </div>
+                <div className="flex-1">
+                  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 mb-0.5">Terme non significatif</p>
+                  <h2 className="text-sm font-semibold text-gray-900 dark:text-white font-mono">{label}</h2>
+                </div>
+                <button onClick={() => setNsTermHelp(null)}
+                  className="size-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
+                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
+                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
+                  </svg>
+                </button>
+              </div>
+
+              <div className="px-5 py-4 space-y-3 text-xs">
+                <div className="rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-4 py-3">
+                  <p className="font-semibold text-gray-700 dark:text-gray-200 mb-2">Résultat du test de Student</p>
+                  <div className="space-y-1 font-mono text-gray-600 dark:text-gray-300">
+                    <p>b = {coeff.toFixed(4)} · s(b) = {se?.toFixed(4) || "—"}</p>
+                    <p>t = b / s(b) = {tStat}</p>
+                    <p>Prob &gt; |t| = <span className="text-amber-600 dark:text-amber-400 font-semibold">{pFmt}</span> ≥ 0.05 → <span className="text-gray-500">non significatif</span></p>
+                  </div>
+                </div>
+
+                <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 px-4 py-3">
+                  <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1">Qu'est-ce que ça signifie ?</p>
+                  <p className="text-amber-700 dark:text-amber-400 leading-relaxed">
+                    {isInteraction
+                      ? `L'interaction ${label} a une probabilité de ${pFmt} d'être due au hasard. On ne peut pas affirmer que l'effet combiné de ces facteurs est réel avec un niveau de confiance de 95 %.`
+                      : `${label} a une probabilité de ${pFmt} d'être dû au hasard. On ne peut pas affirmer que ce facteur a un effet réel sur la réponse avec un niveau de confiance de 95 %.`}
+                  </p>
+                </div>
+
+                {dfE < 3 && (
+                  <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 px-4 py-3">
+                    <p className="font-semibold text-red-700 dark:text-red-300 mb-1">
+                      Cause probable : dfE = {dfE} (trop faible)
+                    </p>
+                    <p className="text-red-600 dark:text-red-400 leading-relaxed">
+                      Avec seulement {dfE} degré(s) de liberté résiduel(s), le test de Student
+                      manque de puissance pour détecter des effets significatifs, même réels.
+                      Le seuil critique est très élevé (t critique ≈ {dfE === 1 ? "12.71" : dfE === 2 ? "4.30" : "3.18"}).
+                    </p>
+                  </div>
+                )}
+
+                <div className="rounded-lg bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-700 px-4 py-3">
+                  <p className="font-semibold text-indigo-700 dark:text-indigo-300 mb-1">Que faire ?</p>
+                  <ul className="space-y-1 text-indigo-600 dark:text-indigo-400 leading-relaxed">
+                    {dfE < 3 ? (
+                      <li>→ Retirer d'autres termes non significatifs du modèle (Partie 3) pour augmenter dfE</li>
+                    ) : (
+                      <>
+                        <li>→ Retirer ce terme du modèle pour simplifier et gagner 1 degré de liberté</li>
+                        <li>→ Après retrait, recalculer : les autres termes peuvent devenir plus significatifs</li>
+                        {isInteraction && (
+                          <li>→ Une interaction non significative peut souvent être ignorée en première approximation</li>
+                        )}
+                      </>
+                    )}
+                  </ul>
+                </div>
+              </div>
+
+              <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 text-center text-[10px] text-gray-400">
+                Basé sur le référentiel BTS Métiers de la Chimie — Plans d'expériences
+              </div>
+            </div>
+          </div>
+        );
+      })()}
     </div>
+    </HelpProvider>
   );
 }
+// ── Wrapper qui fournit le contexte compact ──────────────────────────────────
+export default function PlanFactoriel() {
+  return (
+    <CompactProvider>
+      <PlanFactorielInner />
+    </CompactProvider>
+  );
+}
```