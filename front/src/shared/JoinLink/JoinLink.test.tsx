import { screen } from "@testing-library/react";
import { renderRoute } from "../../testUtils";
import { JoinQr, joinLink } from "./JoinLink";

it("draws a dark code on white with a quiet zone, whatever scheme the app is in", () => {
    renderRoute(<JoinQr joinCode="abc" active />);

    const [field, modules] = document.querySelectorAll(".join-qr-code svg path");
    expect(field).toHaveAttribute("fill", "#FFFFFF");
    expect(modules).toHaveAttribute("fill", "#2A1F14");
    // The first module is four in from the edge.
    expect(modules.getAttribute("d")).toMatch(/^M4[ ,]4/);
    expect(screen.getByText(joinLink("abc"))).toBeInTheDocument();
});

it("offers no code for a session that takes nobody in", () => {
    renderRoute(<JoinQr joinCode="abc" active={false} />);

    expect(screen.getByText("join.closedSession")).toBeInTheDocument();
    expect(document.querySelector("svg")).not.toBeInTheDocument();
});
