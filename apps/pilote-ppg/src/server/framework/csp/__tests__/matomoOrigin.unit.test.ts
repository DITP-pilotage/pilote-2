import { matomoOriginOf } from "@/server/framework/csp/matomoOrigin";

describe("matomoOriginOf", () => {
  it("rend l'origine d'une URL Matomo", () => {
    expect(matomoOriginOf("https://http-catcher.localhost/in/ppg")).toBe(
      "https://http-catcher.localhost",
    );
  });

  it.each(["TBD", "", "stats.beta.gouv.fr"])(
    "rend undefined pour « %s », qui n'est pas une URL",
    (rawUrl) => {
      expect(matomoOriginOf(rawUrl)).toBeUndefined();
    },
  );

  it("rend undefined sans valeur", () => {
    expect(matomoOriginOf(undefined)).toBeUndefined();
  });

  it("rend undefined pour un autre protocole que http ou https", () => {
    expect(matomoOriginOf("javascript:alert(1)")).toBeUndefined();
  });
});
