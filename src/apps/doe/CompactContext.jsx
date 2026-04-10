// ─── CompactContext.jsx ───────────────────────────────────────────────────────
// Contexte global pour le mode compact (moins de padding, texte réduit)
// Usage :
//   const { compact, setCompact } = useCompact();
//   const cls = useCls("text-sm p-5", "text-xs p-3"); // retourne selon le mode

import { createContext, useContext, useState } from "react";

const CompactCtx = createContext({ compact: false, setCompact: () => {} });

export function CompactProvider({ children }) {
  const [compact, setCompact] = useState(false);
  return (
    <CompactCtx.Provider value={{ compact, setCompact }}>
      {children}
    </CompactCtx.Provider>
  );
}

// Hook principal
export function useCompact() {
  return useContext(CompactCtx);
}

// Hook utilitaire : choisit entre deux classes selon le mode
// ex: useCls("p-5 gap-4 text-sm", "p-3 gap-2 text-xs")
export function useCls(normal, dense) {
  const { compact } = useContext(CompactCtx);
  return compact ? dense : normal;
}
