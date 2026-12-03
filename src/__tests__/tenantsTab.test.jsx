import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  fetchAllTenants: vi.fn(async () => [
    { id: "1", name: "Juan's Auto Detailing", slug: "juans-auto-detailing", industry: "auto_detailing", status: "trial" },
    { id: "2", name: "Apex Auto Detailing", slug: "apex-detailing", industry: "auto_detailing", status: "suspended" },
    { id: "3", name: "Route Six Auto", slug: "route-six-auto", industry: "dealership", status: "suspended" },
  ]),
}));
vi.mock("../api/tenants.js", () => ({ fetchAllTenants: mocks.fetchAllTenants }));

import { TenantsTab } from "../pages/potentia/TenantsTab.jsx";

describe("admin Tenants list", () => {
  it("shows only active/trial businesses by default and can reveal hidden ones", async () => {
    render(<TenantsTab />);
    expect(await screen.findByText("Juan's Auto Detailing")).toBeTruthy();
    expect(screen.queryByText("Apex Auto Detailing")).toBeNull();
    expect(screen.queryByText("Route Six Auto")).toBeNull();
    fireEvent.click(screen.getByText("Show hidden (2)"));
    expect(screen.getByText("Apex Auto Detailing")).toBeTruthy();
    expect(screen.getByText("Route Six Auto")).toBeTruthy();
  });
});
