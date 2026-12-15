import { configuration } from "@/config";
import { TchapTeamNotifier } from "@/server/albert/infrastructure/TchapTeamNotifier";
import { envoieMessageTchap } from "@/server/utils/notification-tchap";

vi.mock("@/config", () => ({ configuration: vi.fn() }));
vi.mock("@/server/utils/notification-tchap", () => ({
  envoieMessageTchap: vi.fn(),
}));

const configure = (scalingoEnvironment: string) =>
  vi.mocked(configuration).mockReturnValue({
    scalingoEnvironment,
    tchap: {
      baseUrl: "https://tchap.test",
      accessToken: "jeton-de-test",
      roomIdAlbert: "salon-albert",
    },
  } as ReturnType<typeof configuration>);

describe("TchapTeamNotifier", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("envoie le message dans le salon d'Albert en production", () => {
    // Given
    configure("PROD");

    // When
    new TchapTeamNotifier().notify({ message: "Albert est perturbé" });

    // Then
    expect(vi.mocked(envoieMessageTchap).mock.calls).toEqual([
      [
        "Albert est perturbé",
        "https://tchap.test",
        "salon-albert",
        "jeton-de-test",
      ],
    ]);
  });

  it("n'envoie rien hors production", () => {
    // Given
    configure("PREPROD");

    // When
    new TchapTeamNotifier().notify({ message: "Albert est perturbé" });

    // Then
    expect(envoieMessageTchap).not.toHaveBeenCalled();
  });
});
