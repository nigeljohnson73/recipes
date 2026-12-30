# Conversions

The app reads this file to work out amounts. Add a line, save the file, and it is used everywhere.
Plurals are handled for you: `cup` also covers `cups`.

## Units

One per line: the names it goes by, then `=`, then its size in `g` or `ml`.
A plain pint, quart, gallon or fl oz is the UK size. Write `US pint` in a recipe for the American one.

- g, gram, gramme = 1 g
- kg, kilo, kilogram = 1000 g
- mg, milligram = 0.001 g
- oz, ounce = 28.3495 g
- lb, pound = 453.592 g
- stone = 6350.29 g
- stick = 113.4 g
- ml, millilitre, milliliter = 1 ml
- cl, centilitre = 10 ml
- dl, decilitre = 100 ml
- l, litre, liter = 1000 ml
- tsp, teaspoon = 5 ml
- dsp, dessertspoon = 10 ml
- tbsp, tbs, tablespoon = 15 ml
- cup, US cup = 236.588 ml
- metric cup, UK cup = 250 ml
- fl oz, floz, fluid ounce = 28.4131 ml
- pint, pt = 568.261 ml
- quart = 1136.52 ml
- gallon = 4546.09 ml
- US fl oz, US fluid ounce = 29.5735 ml
- US pint = 473.176 ml
- US quart = 946.353 ml
- US gallon = 3785.41 ml

## Counted things

Words that are counted rather than weighed, as in "2 cloves garlic".

- clove
- pinch
- dash
- splash
- drizzle
- glug
- knob
- piece
- thumb
- handful
- bunch
- sprig
- stalk
- slice
- rasher
- sheet
- head
- tin
- can
- jar
- packet
- sachet
- bottle
- carton
- pack
- pot
- tub
- block
- ball
- bag

## Ingredient weights

What a measure of something weighs, so that cups and spoons can be shown in grams.
Use any unit from the list above. The name nearest the end wins, so `peanut oil` is an oil. If two end together, the longer one wins: `rice flour` beats `flour`.

- flour: 1 cup = 125 g
- wholemeal flour, whole wheat flour: 1 cup = 120 g
- cornflour, corn flour, cornstarch: 1 tbsp = 8 g
- ground almonds, almond flour: 1 cup = 96 g
- sugar: 1 cup = 200 g
- brown sugar, muscovado sugar: 1 cup = 213 g
- icing sugar, powdered sugar, confectioners sugar: 1 cup = 115 g
- butter, margarine, lard: 1 cup = 227 g
- peanut butter: 1 cup = 270 g
- honey: 1 cup = 340 g
- golden syrup, treacle, molasses, corn syrup: 1 cup = 340 g
- maple syrup: 1 cup = 315 g
- cocoa, cocoa powder: 1 cup = 85 g
- chocolate, chocolate chips, chocolate chunks: 1 cup = 170 g
- oats: 1 cup = 90 g
- rice: 1 cup = 190 g
- couscous: 1 cup = 175 g
- quinoa: 1 cup = 170 g
- polenta, cornmeal: 1 cup = 150 g
- lentils, split peas: 1 cup = 190 g
- breadcrumbs: 1 cup = 110 g
- fresh breadcrumbs, panko breadcrumbs, panko: 1 cup = 55 g
- cheddar, grated cheese, mozzarella: 1 cup = 113 g
- parmesan: 1 cup = 100 g
- cream cheese, mascarpone, ricotta: 1 cup = 230 g
- yoghurt, yogurt: 1 cup = 245 g
- soured cream, sour cream, creme fraiche, crème fraîche: 1 cup = 230 g
- mayonnaise: 1 cup = 220 g
- tomato puree, tomato purée, tomato paste: 1 tbsp = 16 g
- raisins, sultanas, currants: 1 cup = 150 g
- walnuts, pecans: 1 cup = 113 g
- almonds, hazelnuts, peanuts: 1 cup = 142 g
- cashews, cashew nuts: 1 cup = 113 g
- pistachios: 1 cup = 120 g
- pine nuts, sesame seeds: 1 cup = 142 g
- sunflower seeds: 1 cup = 140 g
- desiccated coconut: 1 cup = 85 g
- peas: 1 cup = 145 g
- sweetcorn: 1 cup = 165 g
- blueberries: 1 cup = 150 g
- raspberries: 1 cup = 125 g
- salt: 1 tsp = 6 g
- sea salt flakes, flaky salt: 1 tsp = 4 g
- baking powder: 1 tsp = 4 g
- bicarbonate of soda, baking soda: 1 tsp = 6 g
- dried yeast, instant yeast, yeast: 1 tsp = 3 g

### Names that contain another ingredient

Rice flour isn't rice, and milk powder isn't milk. Each of these has its own weight, so the app doesn't go by the shorter name inside it.

- rice flour: 1 cup = 142 g
- oat flour: 1 cup = 92 g
- rye flour: 1 cup = 106 g
- spelt flour: 1 cup = 99 g
- buckwheat flour: 1 cup = 120 g
- gram flour, chickpea flour: 1 cup = 85 g
- coconut flour: 1 cup = 128 g
- tapioca flour: 1 cup = 113 g
- potato starch: 1 cup = 152 g
- oat bran: 1 cup = 106 g
- milk powder, powdered milk: 1 cup = 100 g
- buttermilk powder: 2 tbsp = 18 g
- cream of tartar: 1 tsp = 3 g
- custard powder: 1 tbsp = 8 g
- almond butter: 1 cup = 272 g
- almond paste, marzipan: 1 cup = 259 g
- flaked almonds, sliced almonds: 1 cup = 86 g
- slivered almonds: 1 cup = 114 g
- peanut butter chips, butterscotch chips: 1 cup = 170 g
- chocolate spread, Nutella: 1 cup = 298 g
- cocoa nibs, cacao nibs: 1 cup = 120 g
- coconut sugar: 1 cup = 154 g
- maple sugar: 1 cup = 156 g
- demerara sugar: 1 cup = 220 g
- coconut flakes: 1 cup = 60 g
- cooked rice: 1 cup = 170 g
- rice krispies, puffed rice: 1 cup = 28 g

## Look-alikes

These also contain another ingredient's name, but shouldn't use its weight. The app leaves them in whatever you wrote: weights stay weights, and volumes stay volumes.

- butter lettuce, cream crackers, stock cubes, wine gums, water chestnuts
- rice noodles, rice paper, rice cakes, cauliflower rice
- flour tortillas, corn tortillas
- salt beef, salt cod
- hot chocolate powder, drinking chocolate, chocolate biscuits, chocolate cake

## Measured by volume

These stay as millilitres or spoons.

- milk, buttermilk, water, stock, broth, cream, double cream, single cream
- oil, vinegar, wine, juice, sauce, passata, beer, cider, rum, brandy
- extract, essence, beans, mirin, ketchup, mustard, ice cream, sugar syrup
