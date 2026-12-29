import { GRID } from "./drawing";
import { drawingOf, type Pictured } from "./ingredientArt";

/** The ingredient's picture as decoration: its name has to stand beside it. */
export function IngredientArt({ ingredient, className }: { ingredient: Pictured; className?: string }) {
    return (
        <svg viewBox={`0 0 ${GRID} ${GRID}`} className={className} aria-hidden focusable="false">
            {drawingOf(ingredient).map((shape, index) => (
                // eslint-disable-next-line @eslint-react/no-array-index-key -- a shape is its place in the drawing
                <path key={index} fill="none" strokeLinecap="round" strokeLinejoin="round" {...shape} />
            ))}
        </svg>
    );
}
