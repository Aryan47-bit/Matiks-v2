// @vitest-environment jsdom
import { render, screen, fireEvent } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import Arcade from "./Arcade";
it("exposes quick play and navigable rules", () => {
  const start = vi.fn(),
    go = vi.fn();
  render(<Arcade start={start} go={go} home />);
  fireEvent.click(screen.getAllByText("Play")[0]);
  expect(start).toHaveBeenCalledWith("nexus");
  fireEvent.click(screen.getAllByText("Rules")[1]);
  expect(go).toHaveBeenCalledWith("/arcade/rush");
});
