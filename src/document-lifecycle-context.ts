import { createContext, useContext } from 'react'

export interface DocumentLifecycleContextValue {
  /**
   * Incrémenté à chaque remplacement de document (Nouveau document confirmé ou
   * Import valide appliqué). Les popovers POI s'y abonnent pour se fermer et
   * réinitialiser leurs recherches en cours (tickets 06/07).
   */
  documentGeneration: number
}

export const DocumentLifecycleContext = createContext<DocumentLifecycleContextValue>({
  documentGeneration: 0,
})

export function useDocumentLifecycle(): DocumentLifecycleContextValue {
  return useContext(DocumentLifecycleContext)
}
