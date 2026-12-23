import { fireEvent, render, screen, within } from "@testing-library/react";
import { PanCardPhoto } from "./PanCardPhoto";

const pan = { name: "Goldene Kartoffel", photo: "/api/pictures/first" };

it("shows nothing for a pan without a photo", () => {
    const { container } = render(<PanCardPhoto pan={{ ...pan, photo: null }} />);
    expect(container).toBeEmptyDOMElement();
});

it("loads the photo only when it is scrolled to, and opens it whole", async () => {
    render(<PanCardPhoto pan={pan} />);
    const photo = screen.getByRole("img", { name: "panPhoto.alt" });
    expect(photo).toHaveAttribute("src", pan.photo);
    expect(photo).toHaveAttribute("loading", "lazy");

    fireEvent.click(screen.getByRole("button"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("img", { name: "panPhoto.alt" })).toHaveAttribute("src", pan.photo);
});

it("says so when the photo is gone or didn't load, tries again on a tap, and shows a new one at once", () => {
    const { rerender } = render(<PanCardPhoto pan={pan} />);
    fireEvent.error(screen.getByRole("img", { name: "panPhoto.alt" }));
    expect(screen.queryByRole("img", { name: "panPhoto.alt" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /panPhoto\.notLoaded/ }));
    fireEvent.error(screen.getByRole("img", { name: "panPhoto.alt" }));
    rerender(<PanCardPhoto pan={{ ...pan, photo: "/api/pictures/second" }} />);
    expect(screen.getByRole("img", { name: "panPhoto.alt" })).toHaveAttribute("src", "/api/pictures/second");
});
