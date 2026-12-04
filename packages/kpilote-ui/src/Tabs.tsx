import { Tabs as TabsPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'

import { clsxm } from './clsxm'

export const Tabs = TabsPrimitive.Root

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={clsxm('flex flex-wrap gap-x-6 border-b border-border', className)}
      {...props}
    />
  )
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={clsxm(
        // Onglet souligné : le -mb-px pose le trait de l'onglet sur le filet de la liste.
        '-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 border-transparent pb-[9px] pt-2 text-sm text-text-muted transition-colors',
        'hover:text-text',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        // Actif : seul le trait est bleu, le libellé passe en noir.
        'data-[state=active]:border-primary data-[state=active]:font-medium data-[state=active]:text-text',
        className,
      )}
      {...props}
    />
  )
}

// Sans cadre ni padding : le contenu d'un onglet vit dans la page, pas dans une boîte.
// L'appelant pose l'espace sous la liste d'onglets.
export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content className={clsxm('focus-visible:outline-none', className)} {...props} />
  )
}
