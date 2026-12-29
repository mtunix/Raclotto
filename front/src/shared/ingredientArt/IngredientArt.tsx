import { type Pictured, drawingOf } from "./ingredientArt";
import { PaperPicture } from "./PaperPicture";

/** The ingredient's picture as decoration: its name has to stand beside it. */
export function IngredientArt({ ingredient, className }: { ingredient: Pictured; className?: string }) {
    return <PaperPicture drawing={drawingOf(ingredient)} className={className} />;
}
