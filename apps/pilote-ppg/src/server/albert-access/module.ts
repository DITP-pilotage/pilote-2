import {
  defineModule,
  type ExtractScope,
  type NoExports,
  type VerifyCradle,
} from "@/server/module-system";
import type { FrameworkDependencies } from "@/server/framework/module";
import type { GestionContenuExports } from "@/server/gestion-contenu/module";
import type { ParametrageNouveautesExports } from "@/server/parametrage-nouveautes/module";
import { AlbertAccessRepository } from "./domain/ports/AlbertAccessRepository";
import { PrismaAlbertAccessRepository } from "./infrastructure/adapters/PrismaAlbertAccessRepository";
import { ListProfilsUseCase } from "./usecases/ListProfilsUseCase";
import { SetProfilActiveUseCase } from "./usecases/SetProfilActiveUseCase";
import { ListUtilisateursUseCase } from "./usecases/ListUtilisateursUseCase";
import { SearchUtilisateursUseCase } from "./usecases/SearchUtilisateursUseCase";
import { AddUtilisateurUseCase } from "./usecases/AddUtilisateurUseCase";
import { RemoveUtilisateurUseCase } from "./usecases/RemoveUtilisateurUseCase";
import { CheckAlbertAccessUseCase } from "./usecases/CheckAlbertAccessUseCase";
import { AssertAlbertAccessUseCase } from "./usecases/AssertAlbertAccessUseCase";
import { GetExperimentationUseCase } from "./usecases/GetExperimentationUseCase";
import { RecordAcceptationUseCase } from "./usecases/RecordAcceptationUseCase";

type AlbertAccessImports = FrameworkDependencies &
  GestionContenuExports &
  ParametrageNouveautesExports;

type AlbertAccessOwnCradle = {
  albertAccessRepository: AlbertAccessRepository;
  listProfilsUseCase: ListProfilsUseCase;
  setProfilActiveUseCase: SetProfilActiveUseCase;
  listUtilisateursUseCase: ListUtilisateursUseCase;
  searchUtilisateursUseCase: SearchUtilisateursUseCase;
  addUtilisateurUseCase: AddUtilisateurUseCase;
  removeUtilisateurUseCase: RemoveUtilisateurUseCase;
  checkAlbertAccessUseCase: CheckAlbertAccessUseCase;
  assertAlbertAccessUseCase: AssertAlbertAccessUseCase;
  getExperimentationUseCase: GetExperimentationUseCase;
  recordAcceptationUseCase: RecordAcceptationUseCase;
};

type AlbertAccessCradle = AlbertAccessOwnCradle & AlbertAccessImports;

export const albertAccessModule = defineModule<NoExports, AlbertAccessCradle>()(
  {
    name: "albertAccess",
    imports: ["framework", "gestionContenu", "parametrageNouveautes"],
    exports: [],
    register: (container, { asModuleClass }) => {
      container.register({
        albertAccessRepository: asModuleClass(PrismaAlbertAccessRepository),
        listProfilsUseCase: asModuleClass(ListProfilsUseCase),
        setProfilActiveUseCase: asModuleClass(SetProfilActiveUseCase),
        listUtilisateursUseCase: asModuleClass(ListUtilisateursUseCase),
        searchUtilisateursUseCase: asModuleClass(SearchUtilisateursUseCase),
        addUtilisateurUseCase: asModuleClass(AddUtilisateurUseCase),
        removeUtilisateurUseCase: asModuleClass(RemoveUtilisateurUseCase),
        checkAlbertAccessUseCase: asModuleClass(CheckAlbertAccessUseCase),
        assertAlbertAccessUseCase: asModuleClass(AssertAlbertAccessUseCase),
        getExperimentationUseCase: asModuleClass(GetExperimentationUseCase),
        recordAcceptationUseCase: asModuleClass(RecordAcceptationUseCase),
      } satisfies VerifyCradle<AlbertAccessOwnCradle>);
    },
  },
);

type Scope = ExtractScope<typeof albertAccessModule>;
export type Inject<K extends keyof Scope> = Pick<Scope, K>;
