import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import OperationsPanel from "./OperationsPanel"
import { Ctx } from "./store-context"
import type { Store } from "./store-context"

vi.mock("./MapView", () => ({ default: () => null }))

describe("OperationsPanel vehicle assignability", () => {
  it("only offers active vehicles in AVAILABLE state for new assignments", () => {
    const store: Store = {
      vehicles: [
        {
          id: "available",
          plate: "ABC123",
          type: "Compactador",
          status: "Disponible",
          capacityKg: 1000,
          capacityYd3: 7,
          isActive: true,
        },
        {
          id: "out-of-service",
          plate: "XYZ789",
          type: "Volqueta",
          status: "Inhabilitado",
          capacityKg: 2000,
          capacityYd3: 12,
          isActive: true,
          outOfServiceReason: "Falla de frenos",
        },
        {
          id: "inactive",
          plate: "DEF456",
          type: "Camión",
          status: "Disponible",
          capacityKg: 1500,
          capacityYd3: 9,
          isActive: false,
        },
      ],
      people: [],
      crews: [{ id: "crew-1", name: "Cuadrilla 1", memberIds: [] }],
      macroroutes: [],
      microroutes: [
        { id: "route-1", macrorouteId: "macro-1", name: "Ruta 1", isActive: true },
      ],
      schedules: [],
      assignments: [],
      add: {
        vehicle: () => {},
        person: () => {},
        crew: () => {},
        macroroute: () => {},
        microroute: () => {},
        schedule: () => {},
        assignment: () => {},
      },
    };

    render(
      <Ctx.Provider value={store}>
        <OperationsPanel />
      </Ctx.Provider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Nueva asignación" }));
    const dialog = screen.getByRole("dialog", { name: "Nueva asignación" });
    const vehicleField = within(dialog).getByLabelText("Vehículo");

    expect(within(vehicleField).getByRole("option", { name: "ABC123" })).toBeTruthy();
    expect(within(vehicleField).queryByRole("option", { name: "XYZ789" })).toBeNull();
    expect(within(vehicleField).queryByRole("option", { name: "DEF456" })).toBeNull();
  });
});
