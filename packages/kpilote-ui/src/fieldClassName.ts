// Apparence commune de ce qui se remplit ou se choisit (saisie, liste déroulante,
// sélecteur) : celle des champs du DSFR, fond gris et trait sombre en bas. Un champ se
// distingue ainsi d'un bouton, qui porte un contour.
export const FIELD_CLASS_NAME = [
  'rounded-t-md bg-field text-text shadow-field transition-colors hover:bg-field-hover',
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  'placeholder:text-text-subtle',
  'disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground disabled:shadow-none',
].join(' ')
