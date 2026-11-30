import { Icone } from "@/components/_commons/Icone";
import { ArrowSLine2Icon } from "@/components/_commons/Icones/ArrowSLine2Icon";
import { clsxm } from "@/utils/clsxm";

/** Le chevron des lignes dépliables des tableaux de l'assistant : vers la droite replié, vers le bas déplié. */
export const IconeDepliage = ({
  deplie,
  className,
}: {
  deplie: boolean;
  className?: string;
}) => (
  <Icone
    className={clsxm(
      "h-4 w-4 shrink-0 text-current transition-transform motion-reduce:transition-none",
      !deplie && "-rotate-90",
      className,
    )}
    icone={ArrowSLine2Icon}
  />
);
