import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

function Greeting({ name }: { name: string }) {
  return <h1>Hola, {name}</h1>;
}

describe("Testing Library infrastructure", () => {
  it("renders a React component", () => {
    render(<Greeting name="Intranet" />);
    expect(screen.getByText("Hola, Intranet")).toBeInTheDocument();
  });
});
