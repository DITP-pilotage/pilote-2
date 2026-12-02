import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  BoutonJeParticipe,
  DELAI_ACTIVATION_PARTICIPATION_MS,
} from "@/components/_commons/ChatUI/ModaleAccueilAssistant";

describe("BoutonJeParticipe", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Ne s'active qu'une fois le délai de lecture écoulé", () => {
    // Given
    const onParticiper = vi.fn();
    render(<BoutonJeParticipe enCours={false} onParticiper={onParticiper} />);
    const bouton = screen.getByRole("button", { name: "Je participe" });

    // When
    fireEvent.click(bouton);
    act(() => vi.advanceTimersByTime(DELAI_ACTIVATION_PARTICIPATION_MS - 1));

    // Then
    expect(bouton).toBeDisabled();
    expect(onParticiper).not.toHaveBeenCalled();

    // When
    act(() => vi.advanceTimersByTime(1));
    fireEvent.click(bouton);

    // Then
    expect(bouton).toBeEnabled();
    expect(onParticiper).toHaveBeenCalledTimes(1);
  });

  it("Reste désactivé pendant l'enregistrement", () => {
    // Given
    render(<BoutonJeParticipe enCours onParticiper={vi.fn()} />);

    // When
    act(() => vi.advanceTimersByTime(DELAI_ACTIVATION_PARTICIPATION_MS));

    // Then
    expect(screen.getByRole("button", { name: "Je participe" })).toBeDisabled();
  });
});
