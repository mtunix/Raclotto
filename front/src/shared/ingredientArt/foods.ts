/**
 * What a drawing shows, and the names it goes by. To add a food, draw it in `drawings/` and give it a line here.
 *
 * `words` are German and English, separated by commas, in any spelling `fold` treats alike (ä, ae, a). What follows a
 * slash is a further ending ("kartoffel/n"), and a word after a hyphen may also end a compound: "-tomate" names a
 * "Fleischtomate", while "ei" names no "Brei". One after an equals sign has to be the whole name: an "Eier-Salat" is no
 * lettuce. The longest match wins, so a false friend needs only a line of its own.
 */
import type { IngredientDto } from "../../api/generated/model";
import type { Drawing } from "./drawing";
import * as animals from "./drawings/animals";
import * as fruit from "./drawings/fruit";
import * as pantry from "./drawings/pantry";
import * as sauces from "./drawings/sauces";
import * as vegetables from "./drawings/vegetables";

export type Colour = "red" | "green" | "yellow" | "black" | "brown" | "white";

/** Draws at the first call, and gives the same drawing ever after. */
type Draw = () => Drawing;

export interface Food {
    art: Draw;
    words: string;
    /** Whose category it takes: "animal" is egg, milk or honey. Left out, it is of plants, or a sauce that is only a colour. */
    of?: "meat" | "fish" | "animal";
    /** The allergen that makes it what it is: a checked ingredient without it is something else. */
    contains?: keyof Pick<IngredientDto, "egg" | "nuts" | "shellfish">;
    /** How it looks if its name says that it is made of plants. */
    plantBased?: Draw;
    /** How it looks in the colour its name gives it. */
    colours?: Partial<Record<Colour, Draw>>;
    /** What a sauce of it looks like. */
    sauce?: Draw;
}

const { veggieSausage, veggiePatty, veggieStrips, plantCheese, plantButter } = pantry;
const { cheeseSauce, herbSauce, hotSauce, redSauce, garlicSauce } = sauces;

export const FOODS: readonly Food[] = [
    // Potatoes, vegetables, mushrooms
    { art: vegetables.potato, words: "-kartoffel/n, -erdapfel, -drilling/e, potato/s, new potato/s, spud/s" },
    { art: vegetables.sweetPotato, words: "-susskartoffel/n, -batate/n, sweet potato/s, yam/s" },
    { art: vegetables.fries, words: "-pommes, -pommes frites, -fritten, susskartoffelpommes, french fries, fries, -kartoffelstabchen" },
    { art: vegetables.rosti, words: "-rosti/s, -rostitaler, -kartoffelpuffer, -reibekuchen, -reiberdatschi, hash brown/s, potato pancake/s" },
    { art: vegetables.croquettes, words: "-krokette/n, croquette/s, potato croquette/s" },
    { art: vegetables.gnocchi, words: "-gnocchi/s, -schupfnudel/n" },
    { art: vegetables.tomato, words: "-tomate/n, -paradeiser, tomato/s", colours: { green: vegetables.greenTomato, yellow: vegetables.yellowTomato }, sauce: redSauce },
    { art: vegetables.cherryTomatoes, words: "-kirschtomate/n, -cocktailtomate/n, -cherrytomate/n, -datteltomate/n, -minitomate/n, -rispentomate/n, -snacktomate/n, cherry tomato/s, vine tomato/s, plum tomato/s, baby tomato/s" },
    {
        art: vegetables.pepper,
        words: "-paprika/s, -paprikaschote/n, bell pepper/s, pepper/s, red pepper/s, sweet pepper/s, pointed pepper/s, capsicum/s",
        colours: { green: vegetables.pepperGreen, yellow: vegetables.pepperYellow },
        sauce: redSauce,
    },
    { art: vegetables.pepperOrange, words: "paprika orange, paprikas orange, orange pepper/s, orange bell pepper/s, orange paprika/s, orangene paprika/s" },
    { art: vegetables.chili, words: "-chili/s, -chilischote/n, -chilli/s, chilies, chillies, chili pepper/s, chilli pepper/s, chile/s, habanero/s", colours: { green: vegetables.greenChili }, sauce: hotSauce },
    { art: vegetables.jalapeno, words: "-jalapeno/s, jalapeno pepper/s", sauce: hotSauce },
    { art: vegetables.pickledPepper, words: "-peperoni/s, -pepperoni, -pfefferoni, -pfefferone/n, pepperoncini, peperoncini, pickled pepper/s" },
    { art: vegetables.corn, words: "-mais, -maiskolben, -maiskolbchen, corn, sweetcorn, baby corn, corn cob/s, corn on the cob" },
    { art: vegetables.onion, words: "-zwiebel/n, -schalotte/n, onion/s, shallot/s", colours: { red: vegetables.redOnion, white: vegetables.whiteOnion } },
    { art: vegetables.friedOnions, words: "-rostzwiebel/n, gerostete zwiebel/n, gebratene zwiebel/n, fried onion/s, crispy onion/s, onion ring/s" },
    { art: pantry.silverOnions, words: "-silberzwiebel/n, -perlzwiebel/n, -essigzwiebel/n, eingelegte zwiebel/n, pickled onion/s, pearl onion/s, silverskin onion/s, cocktail onion/s" },
    { art: vegetables.springOnion, words: "-fruhlingszwiebel/n, -lauchzwiebel/n, spring onion/s, scallion/s, green onion/s" },
    { art: vegetables.leek, words: "lauch, -porree, -lauchstange/n, leek/s" },
    { art: vegetables.garlic, words: "-knoblauch, -knobi, garlic, garlic clove/s", sauce: garlicSauce },
    { art: vegetables.broccoli, words: "-brokkoli, -broccoli, brocoli, brokoli" },
    { art: vegetables.cauliflower, words: "-blumenkohl, -karfiol, cauliflower/s" },
    { art: vegetables.zucchini, words: "-zucchini/s, zuchini, zucchetti, courgette/s" },
    { art: vegetables.eggplant, words: "-aubergine/n/s, -melanzani, eggplant/s" },
    { art: vegetables.cucumber, words: "-gurke/n, -salatgurke/n, cucumber/s" },
    { art: vegetables.gherkins, words: "-cornichon/s, -gewurzgurke/n, -essiggurke/n, -senfgurke/n, -salzgurke/n, -delikatessgurke/n, saure gurke/n, saure gurkchen, -gurkchen, -gurkerl, gherkin/s, pickle/s, pickled cucumber/s, dill pickle/s, eingelegte gurke/n" },
    { art: vegetables.carrot, words: "-karotte/n, -mohre/n, -mohrrube/n, -ruebli, carrot/s" },
    { art: vegetables.peas, words: "erbse/n, zuckererbse/n, -zuckerschote/n, pea/s, snow pea/s, sugar snap/s" },
    { art: vegetables.greenBeans, words: "bohne/n, grune bohne/n, -prinzessbohne/n, -buschbohne/n, -brechbohne/n, -stangenbohne/n, green bean/s, bean/s, french bean/s", colours: { red: vegetables.kidneyBeans, black: vegetables.blackBeans, white: vegetables.whiteBeans } },
    { art: vegetables.kidneyBeans, words: "-kidneybohne/n, kidney bean/s" },
    { art: vegetables.whiteBeans, words: "butter bean/s, cannellini, cannellini bean/s, riesenbohne/n" },
    { art: vegetables.chickpeas, words: "-kichererbse/n, chickpea/s, chick pea/s, garbanzo/s" },
    { art: vegetables.spinach, words: "-spinat, -blattspinat, spinach" },
    { art: vegetables.rocket, words: "-rucola, -ruccola, -rauke, arugula, rocket" },
    { art: vegetables.wildGarlic, words: "-barlauch, wild garlic, ramsons" },
    { art: vegetables.lettuce, words: "=salat, =gemischter salat, =gruner salat, =salad, =green salad, =mixed salad, -kopfsalat, -blattsalat, -feldsalat, -eisbergsalat, lettuce, iceberg lettuce, lamb s lettuce" },
    { art: vegetables.cabbage, words: "-weisskohl, -spitzkohl, -wirsing, -weisskraut, =kohl, cabbage/s", colours: { red: vegetables.redCabbage } },
    { art: vegetables.redCabbage, words: "-rotkohl, -blaukraut, -rotkraut" },
    { art: pantry.pickledCabbage, words: "-sauerkraut, -krautsalat, coleslaw, cole slaw" },
    { art: pantry.kimchi, words: "-kimchi" },
    { art: vegetables.brusselsSprout, words: "-rosenkohl, brussels sprout/s, brussel sprout/s" },
    { art: vegetables.asparagus, words: "asparagus, asparagus spear/s", colours: { white: vegetables.whiteAsparagus } },
    { art: vegetables.whiteAsparagus, words: "-spargel", colours: { green: vegetables.asparagus } },
    { art: vegetables.pumpkin, words: "-kurbis/se, -hokkaido, pumpkin/s, squash" },
    { art: vegetables.butternut, words: "-butternut, -butternuss, -butternutkurbis/se, -butternusskurbis/se, butternut squash" },
    { art: vegetables.beetroot, words: "rote bete, rote beete, rote beten, rote rube/n, rotebete, -randen, beetroot/s, beet/s" },
    { art: vegetables.radish, words: "-radieschen, radish/es, radi" },
    { art: vegetables.olives, words: "-olive/n/s", colours: { black: vegetables.blackOlives } },
    { art: vegetables.artichoke, words: "-artischocke/n, -artischockenherz/en, artichoke/s, artichoke heart/s" },
    { art: vegetables.avocado, words: "-avocado/s", sauce: sauces.guacamole },
    { art: vegetables.mushroom, words: "-champignon/s, -pilz/e, -egerling/e, mushroom/s, button mushroom/s", colours: { brown: vegetables.brownMushroom } },
    { art: vegetables.brownMushroom, words: "-steinpilz/e, -kraeuterseitling/e, -shiitake, porcini, cremini, chestnut mushroom/s, portobello/s" },
    { art: vegetables.chanterelle, words: "-pfifferling/e, -eierschwammerl/n, -eierschwamme, chanterelle/s" },

    // Fruit
    { art: fruit.pineapple, words: "-ananas, -ananasring/e, pineapple/s, pineapple ring/s" },
    { art: fruit.pear, words: "-birne/n, pear/s" },
    { art: fruit.apple, words: "-apfel, apple/s", colours: { green: fruit.greenApple } },
    { art: fruit.mango, words: "-mango/s, mangoes", sauce: sauces.chutney },
    { art: fruit.peach, words: "-pfirsich/e, -aprikose/n, -nektarine/n, -marille/n, peach/es, apricot/s, nectarine/s" },
    { art: fruit.banana, words: "-banane/n, banana/s" },
    { art: fruit.grapes, words: "-traube/n, -weintraube/n, -weinbeere/n, grape/s", colours: { red: fruit.redGrapes, black: fruit.redGrapes } },
    { art: fruit.fig, words: "-feige/n, fig/s" },
    { art: fruit.strawberry, words: "-erdbeere/n, strawberry, strawberries" },
    { art: fruit.lemon, words: "-zitrone/n, lemon/s" },
    { art: fruit.orange, words: "-orange/n/s, -apfelsine/n, -mandarine/n, -clementine/n, mandarin/s, tangerine/s, satsuma/s" },
    { art: fruit.cranberries, words: "-preiselbeere/n, -cranberry/s, cranberries, -johannisbeere/n, lingonberry, lingonberries, redcurrant/s", sauce: sauces.cranberrySauce },
    { art: fruit.blueberries, words: "-blaubeere/n, -heidelbeere/n, blueberry, blueberries" },
    { art: fruit.cherries, words: "-kirsche/n, cherry, cherries" },
    { art: fruit.plum, words: "-pflaume/n, -zwetschge/n, -zwetschke/n, plum/s, prune/s" },
    { art: fruit.kiwi, words: "-kiwi/s, kiwi fruit/s" },
    { art: fruit.pomegranate, words: "-granatapfel, -granatapfelkerne, pomegranate/s, pomegranate seed/s" },
    { art: fruit.dates, words: "-dattel/n, date/s" },
    { art: fruit.raisins, words: "-rosine/n, -sultanine/n, raisin/s, sultana/s" },
    { art: fruit.coconut, words: "-kokos, -kokosnuss, -kokosmilch, -kokosnussmilch, -kokosraspel/n, -kokosflocken, coconut/s, coconut milk" },

    // Meat
    { art: animals.bacon, of: "meat", words: "-speck, -bacon, -bauchspeck, -schinkenspeck, -pancetta, bacon rasher/s, bacon strip/s", plantBased: veggieStrips },
    { art: animals.baconBits, of: "meat", words: "-speckwurfel, -schinkenwurfel, -baconwurfel, -lardons, bacon bit/s, bacon cube/s, diced bacon, diced ham", plantBased: veggieStrips },
    { art: animals.baconDates, of: "meat", words: "datteln im speckmantel, dattel im speckmantel, speckdattel/n, bacon wrapped date/s, dates in bacon, dates wrapped in bacon, datteln mit speck" },
    { art: animals.ham, of: "meat", words: "-schinken, ham, -prosciutto, -serrano, parma ham, -bresaola, -bundnerfleisch, gammon", plantBased: veggieSausage },
    { art: animals.salami, of: "meat", words: "-salami/s, -pepperoni, -peperoni, -cervelatwurst", plantBased: veggieSausage },
    { art: animals.chorizo, of: "meat", words: "-chorizo/s, -cabanossi, -cabanossis, -kabanos, -salsiccia, -sucuk, -merguez", plantBased: veggieSausage },
    { art: animals.sausage, of: "meat", words: "-wurst, -wurste, -wurstchen, -bratwurst, -bratwurste, -bratwurstchen, -krakauer, -kasekrainer, sausage/s, bratwursts", plantBased: veggieSausage },
    { art: animals.wieners, of: "meat", words: "wiener, wienerle, wiener wurst/e, wiener wurstchen, -frankfurter, frankfurter wurstchen, -cocktailwurstchen, -bockwurst, -bockwurste, -saitenwurstle, -saitling/e, -hotdog/s, hot dog/s", plantBased: veggieSausage },
    { art: animals.steak, of: "meat", words: "-steak/s, -rind, -rinder, -rindfleisch, -rinderfilet, -rumpsteak, -roastbeef, fleisch, beef, meat, roast beef", plantBased: veggiePatty },
    { art: animals.porkChop, of: "meat", words: "-schwein, -schweine, -schweinefleisch, -schweinefilet, -schweinelende, -kotelett/s, -kassler, -kasseler, -lamm, -lammfleisch, -kalb, -kalbfleisch, -kalbs, pork, pork chop/s, lamb, lamb chop/s, veal" },
    { art: animals.chicken, of: "meat", words: "-hahnchen, -huhn, -huhner, -huhnchen, -hendl, -pute, -puten, -hahnchenfleisch, -huhnerfleisch, -putenfleisch, -truthahn, -poulet, -geflugel, chicken, turkey, poultry", plantBased: veggiePatty },
    { art: animals.schnitzel, of: "meat", words: "-schnitzel, wiener schnitzel, -nugget/s, breaded cutlet/s", plantBased: veggiePatty },
    { art: animals.meatballs, of: "meat", words: "-hackfleisch, hack, -hack, gehacktes, -hackfleischballchenballchen, -fleischballchen, -frikadelle/n, -bulette/n, -kottbullar, -fleischpflanzerl, -cevapcici, mett, -hack, meatball/s, minced meat, mince, ground beef, minced beef", plantBased: veggiePatty },
    { art: animals.meatLoaf, of: "meat", words: "-leberkase, -fleischkase, -leberkas, meat loaf, meatloaf", plantBased: veggiePatty },

    // Fish and seafood
    { art: animals.salmon, of: "fish", words: "-lachs, salmon" },
    { art: animals.fish, of: "fish", words: "-fisch, -fische, -forelle/n, -makrele/n, -kabeljau, -zander, -dorsch, -dorade/n, fish, trout, mackerel, cod" },
    { art: animals.sardines, of: "fish", words: "-sardine/n/s, -sardelle/n, -anchovis, -hering/e, -matjes, -sprotte/n, anchovy, anchovies, herring/s" },
    { art: animals.tuna, of: "fish", words: "-thunfisch, -tunfisch, -thun, tuna, tuna fish" },
    { art: animals.shrimp, of: "fish", contains: "shellfish", words: "-garnele/n, -krabbe/n, -krevette/n, -scampi/s, -shrimp/s, prawn/s, king prawn/s" },
    { art: animals.mussel, of: "fish", contains: "shellfish", words: "-muschel/n, -miesmuschel/n, mussel/s, clam/s" },
    { art: animals.squid, of: "fish", contains: "shellfish", words: "-tintenfisch, -tintenfische, -calamari, -calamaris, -kalmar/e, squid, squid ring/s" },
    { art: animals.fishFingers, of: "fish", words: "-fischstabchen, fish finger/s, fish stick/s" },

    // Cheese, eggs, dairy, honey
    { art: animals.raclette, of: "animal", words: "-raclette, -raclettekase, raclette cheese", plantBased: plantCheese, sauce: cheeseSauce },
    { art: animals.cheese, of: "animal", words: "-kase, -emmentaler, -bergkase, -gruyere, -greyerzer, -cheddar, -morbier, -appenzeller, -tilsiter, -leerdammer, -maasdamer, cheese/s, cheddar cheese, swiss cheese, cheese slice/s", plantBased: plantCheese, sauce: cheeseSauce },
    { art: animals.gouda, of: "animal", words: "-gouda, -goudakase, -edamer, gouda cheese, edam", plantBased: plantCheese, sauce: cheeseSauce },
    { art: animals.parmesan, of: "animal", words: "-parmesan, -parmesankase, -parmigiano, -grana padano, -pecorino, -manchego, parmesan cheese", plantBased: plantCheese, sauce: cheeseSauce },
    { art: animals.blueCheese, of: "animal", words: "-blauschimmelkase, -schimmelkase, -gorgonzola, -roquefort, -edelpilzkase, blue cheese, stilton", plantBased: plantCheese },
    { art: animals.camembert, of: "animal", words: "-camembert/s, -brie, -weichkase, -weissschimmelkase, brie cheese", plantBased: plantCheese },
    { art: animals.mozzarella, of: "animal", words: "-mozzarella, -mozarella, -burrata, mozzarella cheese", plantBased: plantCheese },
    { art: animals.feta, of: "animal", words: "-feta, -fetakase, -schafskase, -schafkase, -hirtenkase, feta cheese, sheep s cheese", plantBased: plantCheese },
    { art: animals.halloumi, of: "animal", words: "-halloumi, -haloumi, -hallumi, -grillkase, -ofenkase, halloumi cheese, grilling cheese", plantBased: plantCheese },
    { art: animals.goatCheese, of: "animal", words: "-ziegenkase, -ziegenfrischkase, goat cheese, goat s cheese, goats cheese", plantBased: plantCheese },
    { art: animals.creamCheese, of: "animal", words: "-frischkase, -krauterfrischkase, -huttenkase, -ricotta, -mascarpone, cream cheese, cottage cheese, soft cheese" },
    { art: animals.boiledEgg, of: "animal", contains: "egg", words: "ei, eier, -huhnerei, -huhnereier, gekochte eier, gekochtes ei, egg/s, boiled egg/s" },
    { art: animals.friedEgg, of: "animal", contains: "egg", words: "-spiegelei, -spiegeleier, fried egg/s" },
    { art: animals.scrambledEgg, of: "animal", contains: "egg", words: "-ruhrei, -ruhreier, scrambled egg/s, -eiermasse" },
    { art: animals.quailEggs, of: "animal", contains: "egg", words: "-wachtelei, -wachteleier, quail egg/s, quail s egg/s" },
    { art: animals.butter, of: "animal", words: "-butter, butterflocken", plantBased: plantButter },
    { art: animals.herbButter, of: "animal", words: "-krauterbutter, -knoblauchbutter, krauter butter, herb butter, garlic butter", plantBased: plantButter },
    { art: animals.milk, of: "animal", words: "-milch, milk, -sahne" },
    { art: animals.honey, of: "animal", words: "-honig, honey" },

    // Bread, dough and what fills
    { art: pantry.bread, words: "-brot, -brote, -brotchen, -graubrot, bread, loaf" },
    { art: pantry.baguette, words: "-baguette/s, -ciabatta, -stangenbrot, -weissbrot, garlic bread, french bread" },
    { art: pantry.toast, words: "-toast, -toastbrot, -toasties, toast bread" },
    { art: pantry.pretzel, words: "-breze/n, -brezel/n, -laugenbrezel/n, pretzel/s" },
    { art: pantry.tortilla, words: "-tortilla/s, -wrap/s, -fladenbrot, -pita, -pitabrot, -naan, -crepe/s, flatbread/s" },
    { art: pantry.nachos, words: "-nacho/s, -tortillachips, tortilla chip/s" },
    { art: pantry.crisps, words: "-chips, -kartoffelchips, crisps, potato chip/s, potato crisp/s" },
    { art: pantry.dough, words: "teig, -pizzateig, -brotteig, -hefeteig, -flammkuchenteig, dough, pizza dough" },
    { art: pantry.noodles, words: "-nudel/n, -spaghetti, -pasta, -penne, -fusilli, -tortellini, -ravioli, -spatzle, -macaroni, -makkaroni, noodle/s" },
    { art: pantry.rice, words: "-reis, -basmati, rice, -couscous, -bulgur, -quinoa" },

    // Nuts and seeds
    { art: pantry.walnut, contains: "nuts", words: "-walnuss, -walnusse, -walnusskerne, -baumnuss, -baumnusse, walnut/s" },
    { art: pantry.almonds, contains: "nuts", words: "-mandel/n, -mandelblattchen, -mandelsplitter, almond/s" },
    { art: pantry.peanut, contains: "nuts", words: "-erdnuss, -erdnusse, peanut/s", sauce: sauces.peanutSauce },
    { art: pantry.hazelnuts, contains: "nuts", words: "-haselnuss, -haselnusse, hazelnut/s" },
    { art: pantry.cashews, contains: "nuts", words: "-cashew/s, -cashewkerne, -cashewnuss, -cashewnusse, cashew nut/s" },
    { art: pantry.pecans, contains: "nuts", words: "-pekannuss, -pekannusse, pecan/s, pecan nut/s" },
    { art: pantry.pistachios, contains: "nuts", words: "-pistazie/n, -pistazienkerne, pistachio/s" },
    { art: pantry.pineNuts, words: "-pinienkerne, pine nut/s, pinenut/s" },
    { art: pantry.sunflowerSeeds, words: "-sonnenblumenkerne, sunflower seed/s" },
    { art: pantry.pumpkinSeeds, words: "-kurbiskerne, pumpkin seed/s" },
    { art: pantry.chestnuts, words: "-kastanie/n, -marone/n, -maroni, -esskastanie/n, chestnut/s" },

    // Herbs, spices, pickles
    { art: pantry.basil, words: "-basilikum, basil", sauce: sauces.pesto },
    { art: pantry.parsley, words: "krauter, -petersilie, -koriander, gemischte krauter, parsley, coriander, cilantro, herb/s", sauce: herbSauce },
    { art: pantry.chives, words: "-schnittlauch, chive/s", sauce: herbSauce },
    { art: pantry.rosemary, words: "-rosmarin, rosemary" },
    { art: pantry.cress, words: "-kresse, cress" },
    { art: pantry.ginger, words: "-ingwer, ginger" },
    { art: pantry.capers, words: "-kaper/n, -kapernapfel, caper/s, caperberries" },
    { art: pantry.pepperShaker, words: "-pfeffer, pfefferkorner, -pfeffermuhle, black pepper, white pepper, ground pepper, peppercorn/s" },
    { art: pantry.saltShaker, words: "-salz, -meersalz, salt, sea salt" },
    { art: pantry.redSpice, words: "-paprikapulver, -chilipulver, -chiliflocken, -raclettegewurz, chili powder, chili flakes, cayenne pepper, paprika powder" },
    { art: pantry.yellowSpice, words: "-currypulver, -kurkuma, curry powder, turmeric" },

    // Sweets
    { art: pantry.chocolate, words: "-schokolade, -schoko, chocolate" },
    { art: pantry.marshmallows, words: "-marshmallow/s" },

    // Made of plants instead
    { art: pantry.tofu, words: "-tofu, -tempeh, -seitan" },
    { art: pantry.falafel, words: "-falafel/n/s, -falafelballchen" },
    { art: veggiePatty, words: "-gemusebratling/e, -bratling/e, veggieburger, veggie burger/s, veggie patty, veggie patties, veggie burger patties, gemuseburger" },
    { art: plantButter, words: "-margarine, margarine" },

];

/** What is a sauce by itself, whatever type the ingredient has. */
export const SAUCES: readonly Food[] = [
    { art: sauces.ketchup, words: "-ketchup, -ketschup, catsup, tomato ketchup, -tomatenketchup" },
    { art: sauces.mustard, words: "-senf, -susssenf, mustard, honey mustard, honig senf, honigsenf, honigsenfsosse, honig senf sosse, senfsosse, honey mustard sauce" },
    { art: sauces.mustardJar, words: "korniger senf, -dijonsenf, dijon senf, dijon mustard, whole grain mustard, wholegrain mustard" },
    { art: sauces.mayonnaise, words: "-mayo, -mayonnaise, -majonase, -majo" },
    { art: sauces.remoulade, words: "-remoulade/nsosse, -tatarsosse, tartar sauce, tartare sauce" },
    { art: sauces.aioli, words: "-aioli, -knoblauchmayo, -knoblauchmayonnaise, garlic mayo, allioli" },
    { art: garlicSauce, words: "-knoblauchsosse, -knoblauchdip, -knoblauchcreme, -knoblauchquark, -knobisosse, garlic sauce, garlic dip" },
    { art: sauces.cocktailSauce, words: "-cocktailsosse, cocktail sauce, -cocktaildip, marie rose sauce, -burgersosse, -hamburgersosse, burger sauce, thousand island, thousand island dressing" },
    { art: sauces.curry, words: "-curry, -currysosse, -currydip, curry sauce, curry dip" },
    { art: sauces.sweetChili, words: "-sweet chili, sweet chilli, -sweetchili, -sweet chili sosse, sweet chili sauce, sweet chilli sauce, -susse chilisosse, -sussscharfe sosse, suss scharfe sosse, sweet and sour sauce" },
    { art: hotSauce, words: "-chilisosse, scharfe sosse, scharfe sauce, -sriracha, -tabasco, -sambal oelek, -sambal, -harissa, hot sauce, chili sauce, chilli sauce" },
    { art: sauces.barbecueSauce, words: "-bbq, -bbq sosse, bbq sauce, -barbecue, -barbecuesosse, barbecue sauce, -grillsosse, -steaksosse, steak sauce, -rauchsosse" },
    { art: sauces.soySauce, words: "-sojasosse, soy sauce, soya sauce, -teriyaki, -teriyakisosse, teriyaki sauce, -worcestersosse, worcestershire sauce, -worcestershiresosse, worcester sauce" },
    { art: sauces.pesto, words: "-pesto, pesto genovese, green pesto, pesto verde", colours: { red: sauces.redPesto } },
    { art: sauces.redPesto, words: "pesto rosso, -tomatenpesto, tomato pesto" },
    { art: sauces.salsa, words: "-salsa, -tomatensalsa, tomato salsa, -taccosalsa" },
    { art: sauces.guacamole, words: "-guacamole, -guacomole, -avocadocreme, -avocadodip" },
    { art: sauces.hummus, words: "-hummus, -humus, -houmous" },
    { art: sauces.tzatziki, words: "-tzatziki, -zaziki, -tsatsiki, -tzaziki" },
    { art: herbSauce, words: "-krauterquark, -krautersosse, -krauterdip, -krautercreme, krauter creme fraiche, herb quark, ranch, ranch dressing, ranch sauce" },
    { art: sauces.whiteSauce, words: "-quark, -schmand, -sauerrahm, -creme fraiche, -cremefine, -joghurt, -jogurt, -yoghurt, -yogurt, -skyr, sour cream, saure sahne, -joghurtsosse, -joghurtdip, yoghurt sauce, bechamel, -bechamelsosse, weisse sosse, helle sosse, white sauce" },
    { art: sauces.greenSauce, words: "grune sosse, frankfurter grune sosse, green sauce, salsa verde, -chimichurri" },
    { art: redSauce, words: "-tomatensosse, tomato sauce, -marinara, -passata, -arrabiata, -ajvar, -arrabbiata, rote sosse, red sauce" },
    { art: cheeseSauce, of: "animal", words: "-kasesosse, -kasedip, cheese sauce, cheese dip, -kasecreme, -obatzda, -obazda" },
    { art: sauces.creamSauce, words: "-rahmsosse, -sahnesosse, cream sauce, -carbonara, alfredo, -caesardressing, caesar dressing" },
    { art: sauces.hollandaise, words: "-hollandaise, sosse hollandaise, sauce hollandaise, -bearnaise, sosse bearnaise, sauce bearnaise, -apfelmus, apple sauce, applesauce" },
    { art: sauces.brownSauce, words: "braune sosse, dunkle sosse, dark sauce, brown sauce, -bratensosse, gravy, -pfeffersosse, pepper sauce" },
    { art: sauces.cranberrySauce, words: "-preiselbeersosse, -cranberrysosse, cranberry sauce, preiselbeer sahne" },
    { art: sauces.chutney, words: "-chutney/s, -relish" },
    { art: sauces.jam, words: "-marmelade/n, -konfiture/n, -gelee, jam/s, jelly" },
    { art: sauces.peanutSauce, contains: "nuts", words: "-erdnusssosse, -erdnussdip, peanut sauce, -satesosse, satay sauce, -satesauce" },
    { art: sauces.nutSpread, contains: "nuts", words: "-erdnussbutter, -erdnussmus, -mandelmus, -cashewmus, -nussmus, nussbutter, -mandelbutter, peanut butter, almond butter, cashew butter, nut butter" },
    { art: sauces.horseradish, words: "-meerrettich, -kren, -sahnemeerrettich, horseradish, horseradish sauce" },
    { art: sauces.oil, words: "ol, -olivenol, -rapsol, -sonnenblumenol, -truffelol, -chiliol, -knoblauchol, -krauterol, -sesamol, olive oil, oil" },
    { art: sauces.vinegar, words: "-essig, -balsamico, -balsamicocreme, -balsamicoessig, vinegar, balsamic, balsamic vinegar, balsamic glaze" },
    { art: sauces.syrup, words: "-ahornsirup, -sirup, maple syrup, syrup, -agavendicksaft" },
];

/** What a word above would wrongly claim: cocoa butter ends like butter. */
export const UNPICTURED = "-kakaobutter, -sheabutter, water chestnut/s";
