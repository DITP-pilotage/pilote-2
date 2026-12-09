// Une proportion (0 à 1) écrite comme une longueur CSS : 0,25 devient « 25% ».
export const toPercent = (ratio: number): string => `${ratio * 100}%`
