import {
  defineModule,
  type ExtractScope,
  type VerifyCradle,
} from "@/server/module-system";
import { CreerNouveauteUseCase } from "./usecases/CreerNouveauteUseCase";
import { PrismaNouveauteRepository } from "./infrastructure/adapters/PrismaNouveauteRepository";
import { NouveauteRepository } from "./domain/ports/NouveauteRepository";
import { ListerNouveautesUseCase } from "./usecases/ListerNouveautesUseCase";
import { ModifierNouveauteUseCase } from "./usecases/ModifierNouveauteUseCase";
import { RecupererDerniereVersionAlbertUseCase } from "./usecases/RecupererDerniereVersionAlbertUseCase";

type ParametrageNouveautesExports = {
  recupererDerniereVersionAlbertUseCase: RecupererDerniereVersionAlbertUseCase;
};

type ParametrageNouveautesCradle = ParametrageNouveautesExports & {
  creerNouveauteUseCase: CreerNouveauteUseCase;
  nouveauteRepository: NouveauteRepository;
  listerNouveautesUseCase: ListerNouveautesUseCase;
  modifierNouveauteUseCase: ModifierNouveauteUseCase;
};

export const parametrageNouveautesModule = defineModule<
  ParametrageNouveautesExports,
  ParametrageNouveautesCradle
>()({
  name: "parametrageNouveautes",
  imports: ["framework"],
  exports: ["recupererDerniereVersionAlbertUseCase"],
  register: (container, { asModuleClass }) => {
    container.register({
      creerNouveauteUseCase: asModuleClass(CreerNouveauteUseCase),
      nouveauteRepository: asModuleClass(PrismaNouveauteRepository),
      listerNouveautesUseCase: asModuleClass(ListerNouveautesUseCase),
      modifierNouveauteUseCase: asModuleClass(ModifierNouveauteUseCase),
      recupererDerniereVersionAlbertUseCase: asModuleClass(
        RecupererDerniereVersionAlbertUseCase,
      ),
    } satisfies VerifyCradle<ParametrageNouveautesCradle>);
  },
});

export type { ParametrageNouveautesExports };

type Scope = ExtractScope<typeof parametrageNouveautesModule>;
export type Inject<K extends keyof Scope> = Pick<Scope, K>;
