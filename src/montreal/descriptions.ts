import type { Dish, Venue } from "./catalog";

// A menu item can share its photo with another serving size, or have none.
// Identify copy by restaurant and menu name, independently of media.
export type Copy = [string, string];
const notes: Record<string, Record<string, Copy>> = {
  Tsukuyomi: {
    "Goma Vegan Ramen": [
      "Thick noodles in sesame broth with tofu and shiitake. Sweet corn and wakame finish the bowl.",
      "Nouilles épaisses au bouillon de sésame, avec tofu et shiitakés. Le maïs et le wakamé complètent le bol.",
    ],
    "Tonkotsu Ramen": [
      "Thin noodles and egg in a long-simmered pork broth. The tofu option changes the topping, but the broth still contains pork.",
      "Nouilles fines et œuf dans un bouillon de porc longuement mijoté. Même avec du tofu, le bouillon reste au porc.",
    ],
    "Miso Ramen": [
      "Miso adds depth to the pork broth. Thick noodles come with corn, egg and wood ear mushrooms.",
      "Le miso relève le bouillon de porc. Les nouilles épaisses sont garnies de maïs, d’œuf et de champignons noirs.",
    ],
    "Asari Shio Ramen": [
      "A lighter broth brings clam and chicken together around fine noodles, egg and two kinds of seaweed.",
      "Un bouillon léger de palourdes et de poulet avec nouilles fines, œuf et deux sortes d’algues.",
    ],
    "Vegan Goma Mazemen": [
      "Toss the thick noodles in sesame sauce with tofu, shiitake and crisp onions. Served without broth.",
      "Nouilles épaisses sans bouillon, à mélanger avec la sauce au sésame, le tofu, les shiitakés et les oignons croustillants.",
    ],
    "Chashu Goma Mazemen": [
      "A poached egg enriches the sesame sauce on these brothless noodles with chashu pork and crisp onions.",
      "Un œuf poché enrichit la sauce sésame de ces nouilles sans bouillon au porc chashu et aux oignons croustillants.",
    ],
    "Chicken Goma Mazemen": [
      "Thick noodles tossed with chicken, sesame sauce and a poached egg, with crisp onions for crunch.",
      "Nouilles épaisses au poulet et au sésame, garnies d’un œuf poché et d’oignons croustillants.",
    ],
    "Beef Sukiyaki Mazemen": [
      "Sukiyaki beef and a soft poached egg top a bowl of noodles with scallions and sesame.",
      "Nouilles au bœuf sukiyaki avec œuf poché, oignons verts et sésame.",
    ],
    "Salmon Zuke Don": [
      "Marinated raw salmon over rice with nori and a house soy and sesame dressing.",
      "Saumon cru mariné sur riz avec nori et sauce maison au soja et au sésame.",
    ],
    "Kara Age Don": [
      "Fried chicken over rice with lettuce, sesame and house mayonnaise. The smaller of two sizes.",
      "Poulet frit sur riz avec laitue, sésame et mayonnaise maison. Le plus petit des deux formats.",
    ],
    "Gyu Don": [
      "Sukiyaki beef and onions on rice, with a poached egg and pickled ginger.",
      "Bœuf sukiyaki et oignons sur riz, avec œuf poché et gingembre mariné.",
    ],
    "Chashu Don": [
      "A small rice bowl with chashu pork, egg and the sharpness of pickled ginger.",
      "Petit bol de riz au porc chashu et à l’œuf, relevé de gingembre mariné.",
    ],
    "Large Chashu Don": [
      "The larger rice bowl pairs slices of chashu pork with egg, sesame, scallions and pickled ginger.",
      "Grand bol de riz au porc chashu, avec œuf, sésame, oignons verts et gingembre mariné.",
    ],
    "Large Kara Age Don": [
      "A full-size portion of fried chicken over rice and lettuce, finished with sesame and house mayo.",
      "Grande portion de poulet frit sur riz et laitue, garnie de sésame et de mayonnaise maison.",
    ],
  },
  "Aux Vivres": {
    "Aux Vivres Burger": [
      "Chipotle mayo brings a little heat to this burger with caramelized onions and pickles.",
      "La mayonnaise au chipotle relève ce burger aux oignons caramélisés et aux cornichons.",
    ],
    "Dragon Bowl": [
      "Brown rice and shredded beets with Dragon sauce, toasted sesame and a choice of grilled tofu or tempeh.",
      "Riz brun et betteraves râpées avec sauce Dragon, sésame grillé et tofu ou tempeh grillé au choix.",
    ],
    "Mezze & Chapati": [
      "Tear the warm chapati to scoop up guacamole, tzatziki, vegetable pâté and tofu cream.",
      "À partager en déchirant le chapati pour le tremper dans le guacamole, le tzatziki, le végépâté et la crème de tofu.",
    ],
    "Buddha Bowl": [
      "Broccoli and bok choy over brown rice with toasted seeds, Buddha sauce and grilled tofu or tempeh.",
      "Brocoli et bok choy sur riz brun, graines grillées, sauce Bouddha et tofu ou tempeh grillé.",
    ],
    "Malai Kofta Thali": [
      "Chickpea dumplings in coconut curry share the plate with brown rice, potato curry and paratha.",
      "Boulettes de pois chiches au cari de coco avec riz brun, cari de pommes de terre et paratha.",
    ],
    "Thai Tacos": [
      "Three corn tortillas with tempeh satay, pickled vegetables and a peanut sauce.",
      "Trois tortillas de maïs avec tempeh satay, légumes marinés et sauce aux arachides.",
    ],
    "Mexicali Burrito": [
      "A whole-wheat wrap filled with chili and brown rice, with guacamole and fresh salsa on the side.",
      "Tortilla de blé entier garnie de chili et de riz brun, accompagnée de guacamole et de salsa fraîche.",
    ],
    "Mumbai Bowl": [
      "Crisp pakoras join a chickpea and potato curry with rice and two chutneys, mint and tamarind.",
      "Pakoras croustillants et cari de pois chiches et de pommes de terre avec riz et chutneys à la menthe et au tamarin.",
    ],
    "Thai Bowl": [
      "Peanut sauce ties together grilled tofu or tempeh, bok choy and pickled vegetables over rice.",
      "La sauce aux arachides accompagne tofu ou tempeh grillé, bok choy et légumes marinés sur riz.",
    ],
    "Dragon Sandwich": [
      "Grilled tempeh and Dragon sauce with a crunch of shredded beet, carrot and red cabbage.",
      "Tempeh grillé et sauce Dragon avec le croquant de la betterave, de la carotte et du chou rouge.",
    ],
    "Mekong Sandwich": [
      "Mint and pickled daikon brighten the grilled tofu and peanut sauce filling.",
      "La menthe et le daikon mariné apportent de la fraîcheur au tofu grillé et à la sauce aux arachides.",
    ],
    BLT: [
      "Smoked coconut takes the place of bacon alongside lettuce, tomato and mayo.",
      "La noix de coco fumée remplace le bacon avec laitue, tomate et mayonnaise.",
    ],
  },
  "India Rosa": {
    "Signature Butter Chicken": [
      "Chicken thighs in the restaurant’s butter sauce with tomato cream and cashews.",
      "Hauts de cuisse de poulet en sauce au beurre maison, crème de tomate et noix de cajou.",
    ],
    "Saag Paneer": [
      "Grilled paneer in a creamy green sauce of spinach and rapini.",
      "Paneer grillé dans une sauce onctueuse aux épinards et aux rapinis.",
    ],
    "Aloo Gobi": [
      "Potatoes and cauliflower simmer together in a spicy masala.",
      "Pommes de terre et chou-fleur mijotés dans un masala relevé.",
    ],
    "Dal Makhani": [
      "Black lentils cooked slowly with butter and a creamy tomato sauce.",
      "Lentilles noires mijotées au beurre dans une sauce crémeuse à la tomate.",
    ],
    "Methi Matar Mushroom": [
      "Fenugreek perfumes mushrooms and peas in an onion, tomato and yogurt sauce.",
      "Le fenugrec parfume champignons et petits pois dans une sauce au yogourt, à la tomate et à l’oignon.",
    ],
    "Paneer Tikka": [
      "Paneer with peppers and onions from the tandoor menu.",
      "Paneer, poivrons et oignons de la sélection tandoori.",
    ],
    "Malai Kofta": [
      "Paneer and potato dumplings with cardamom, dried fruit and a creamy cashew sauce.",
      "Boulettes de paneer et de pommes de terre avec cardamome, fruits secs et sauce crémeuse aux noix de cajou.",
    ],
    "Tikka Masala Chicken": [
      "Chicken thighs in tomato and onion sauce with tandoori spices and cashews.",
      "Hauts de cuisse de poulet en sauce tomate et oignon avec épices tandoori et noix de cajou.",
    ],
    "Vindaloo Lamb": [
      "Red chilli and vinegar give this lamb curry its heat and tang, with garlic and ginger underneath.",
      "Piment rouge et vinaigre donnent du piquant et de l’acidité à ce cari d’agneau à l’ail et au gingembre.",
    ],
    "Madras Chicken": [
      "A South Indian chicken curry softened with coconut cream.",
      "Cari de poulet du sud de l’Inde adouci à la crème de coco.",
    ],
  },
  Escondite: {
    "Baja 2.0": [
      "Tempura cod in flour tortillas with slaw, fresh salsa and matcha crema.",
      "Morue tempura en tortillas de blé avec salade, salsa fraîche et crème au matcha.",
    ],
    Coliflor: [
      "Crisp cauliflower over black bean purée, topped with pepper crema and cilantro.",
      "Chou-fleur croustillant sur purée de haricots noirs avec crème au poivre et coriandre.",
    ],
    "Al Pastor": [
      "Grilled pineapple adds sweetness to pork tacos with onions and cilantro.",
      "L’ananas grillé apporte une touche sucrée à ces tacos de porc aux oignons et à la coriandre.",
    ],
    "Pollos Hermanos": [
      "Fried chicken with cornbread croutons, cabbage and two cremas, chipotle and avocado.",
      "Poulet frit, croûtons de pain de maïs et chou avec deux crèmes, au chipotle et à l’avocat.",
    ],
    "Camarones y Queso": [
      "Shrimp and Oaxaca cheese with peppers, guacamole and chipotle in corn tortillas.",
      "Crevettes et fromage Oaxaca avec poivrons, guacamole et chipotle en tortillas de maïs.",
    ],
    "E’Steak Koreano": [
      "Sirloin tacos with grilled cactus, Oaxaca cheese and pickled jalapeño.",
      "Tacos de surlonge avec cactus grillé, fromage Oaxaca et jalapeño mariné.",
    ],
    "Cochinita Pibil": [
      "Pork cooked in banana leaf with marinated onions and beans in a corn tortilla.",
      "Porc cuit en feuille de bananier avec oignons marinés et haricots dans une tortilla de maïs.",
    ],
  },
  "LOV McGill": {
    "Risotto truffé": [
      "Roasted oyster mushrooms and asparagus over truffled Arborio rice, finished with Parmesan. Served at dinner.",
      "Pleurotes rôties et asperges sur riz Arborio truffé avec une touche de parmesan. Le soir seulement.",
    ],
    "Ravioli fondants": [
      "Squash ravioli with sage brown butter and a scattering of roasted squash.",
      "Raviolis à la courge, beurre noisette à la sauge et dés de courge rôtie.",
    ],
    "Fettuccine façon carbonara": [
      "A vegetarian take with plant-based beef, egg yolk and Parmesan.",
      "Une version végétarienne au bœuf végétal, au jaune d’œuf et au parmesan.",
    ],
    "Burger au chèvre": [
      "Goat cheese and sweet date purée balance the bite of arugula and Dijon on a plant-based patty.",
      "Chèvre et purée de dattes adoucissent la roquette et la moutarde de Dijon sur une galette végétale.",
    ],
    "Salade Déesse": [
      "Green apple and granola bring crunch to lentils, brown rice and greens with tahini dressing.",
      "Pomme verte et granola donnent du croquant aux lentilles, au riz brun et à la verdure avec vinaigrette au tahini.",
    ],
    "Risotto • parmesan végétal": [
      "The dinner risotto with wild mushrooms and asparagus, finished with plant-based Parmesan.",
      "Risotto du soir aux champignons sauvages et aux asperges, garni de parmesan végétal.",
    ],
    "Bol Californien": [
      "Lime and cilantro rice with roasted sweet potato, avocado sauce, pickled peppers and corn chips.",
      "Riz à la lime et à la coriandre avec patate douce rôtie, sauce à l’avocat, piments marinés et croustilles de maïs.",
    ],
    "Cari coco": [
      "Roasted squash and carrots in curry sauce on basmati and quinoa with cashews.",
      "Courge rôtie et carottes en sauce cari sur riz basmati et quinoa, avec noix de cajou.",
    ],
    "Tacos de poisson croustillant": [
      "LOV uses soy protein for these fish-style tacos with avocado, lime and red cabbage.",
      "LOV utilise une protéine de soja pour ces tacos façon poisson à l’avocat, à la lime et au chou rouge.",
    ],
    "Cheeseburger BIG LOV": [
      "Plant-based patty and cheddar with house sauce and pickles on a sesame bun.",
      "Galette et cheddar végétaux avec sauce maison et cornichons dans un pain au sésame.",
    ],
  },
  "Pizzeria Magpie": {
    "Magpie Margherita": [
      "Basil and soft bocconcini over tomato on a wood-fired crust.",
      "Basilic et bocconcini sur une base de tomate, avec une croûte cuite au feu de bois.",
    ],
    Spanakopizza: [
      "Lemon cuts through the salty feta on this spinach pizza.",
      "Une touche de citron équilibre le feta salé sur cette pizza aux épinards.",
    ],
    Pepperoni: [
      "Pepperoni over a classic layer of tomato and mozzarella.",
      "Pepperoni sur une base classique de tomate et de mozzarella.",
    ],
    Amandine: [
      "A sweet and savoury pizza pairing soft ricotta with almonds and honey.",
      "Pizza sucrée-salée mariant la douceur de la ricotta aux amandes et au miel.",
    ],
    Végétarienne: [
      "A vegetable pizza on a base of tomato and mozzarella.",
      "Pizza aux légumes sur une base de tomate et de mozzarella.",
    ],
    Diavola: [
      "Spicy soppressata and basil give Magpie’s Diavola its character.",
      "La soppressata piquante et le basilic signent la Diavola de Magpie.",
    ],
    Mortadella: [
      "Slices of mortadella paired with a nutty pistachio pesto.",
      "Tranches de mortadelle et pesto aux pistaches.",
    ],
  },
  "Pizzeria Gema": {
    "1889": [
      "Gema’s take on a Margherita, with fresh basil, tomato and fior di latte.",
      "La margherita de Gema, avec basilic frais, tomate et fior di latte.",
    ],
    Yann: [
      "Pepperoni and milky fior di latte on a tomato base.",
      "Pepperoni et fior di latte sur une base de tomate.",
    ],
    Ruliano: [
      "Soft leeks and mozzarella beneath confit prosciutto.",
      "Poireaux fondants et mozzarella sous le prosciutto confit.",
    ],
    Diavola: [
      "Calabrian salami, Italian sausage, sharp cheese and pickled peppers on tomato.",
      "Salami calabrais, saucisse italienne, fromage relevé et piments marinés sur tomate.",
    ],
    Affumicata: [
      "House-smoked fior di latte with marinated tomato, Parmesan, basil and oregano.",
      "Fior di latte fumé sur place avec tomate marinée, parmesan, basilic et origan.",
    ],
    Emilia: [
      "Mushrooms, lardo and Parmesan on a cream infused with thyme and onion.",
      "Champignons, lardo et parmesan sur une crème parfumée au thym et à l’oignon.",
    ],
    Crudo: [
      "Prosciutto and arugula over tomato with Parmesan and fior di latte.",
      "Prosciutto et roquette sur tomate avec parmesan et fior di latte.",
    ],
    Vetri: [
      "House pork mortadella and pistachio pesto with Parmesan and fior di latte.",
      "Mortadelle de porc maison et pesto de pistaches avec parmesan et fior di latte.",
    ],
    Capricciosa: [
      "Marinated artichoke, ham, mushrooms and red onion meet fior di latte on tomato.",
      "Artichaut mariné, jambon, champignons et oignon rouge avec fior di latte sur tomate.",
    ],
  },
  "Il Focolaio": {
    Margherita: [
      "Fresh basil, tomato sauce and mozzarella on a wood-fired pizza.",
      "Basilic frais, sauce tomate et mozzarella sur pizza cuite au feu de bois.",
    ],
    Parisienne: [
      "A simple mushroom pizza under melted mozzarella.",
      "Pizza aux champignons sous une couche de mozzarella fondue.",
    ],
    Napoletana: [
      "Anchovies, Kalamata olives and capers give this mozzarella pizza a briny edge.",
      "Anchois, olives Kalamata et câpres donnent une note salée à cette pizza à la mozzarella.",
    ],
    "Alle Vongole": [
      "Clams with parsley and fresh garlic on a mozzarella pizza.",
      "Pizza à la mozzarella, aux palourdes, au persil et à l’ail frais.",
    ],
    Sicilienne: [
      "Ham, mushrooms and green peppers with mozzarella.",
      "Jambon, champignons et poivrons verts avec mozzarella.",
    ],
    "Di carciofi": [
      "Artichoke hearts, black olives and mushrooms on a bed of mozzarella.",
      "Cœurs d’artichauts, olives noires et champignons sur mozzarella.",
    ],
    "Alle Zucchine": [
      "Zucchini and mushrooms with fresh garlic, black olives and mozzarella.",
      "Courgettes et champignons avec ail frais, olives noires et mozzarella.",
    ],
    "St-Denis": [
      "Spicy capicollo and sausage with mushrooms and green peppers.",
      "Capicollo et saucisse épicés avec champignons et poivrons verts.",
    ],
    Broccoli: [
      "Broccoli and garlic with black olives, mushrooms and mozzarella.",
      "Brocoli et ail avec olives noires, champignons et mozzarella.",
    ],
    Cipollite: [
      "Onions and black olives give this mozzarella pizza a sweet and salty contrast.",
      "Oignons et olives noires donnent à cette pizza à la mozzarella un contraste sucré-salé.",
    ],
  },
  "Ma Poule Mouillée": {
    "Poutine portugaise": [
      "Charcoal-grilled chicken, chouriço and São Jorge cheese give this Plateau poutine its Portuguese accent.",
      "Poulet grillé sur charbon, chouriço et fromage São Jorge donnent un accent portugais à cette poutine du Plateau.",
    ],
    "Petite poutine": [
      "A smaller serving of the house poutine with chicken, chouriço and São Jorge cheese.",
      "Petit format de la poutine maison au poulet, au chouriço et au fromage São Jorge.",
    ],
    "Le Louis Cyr": [
      "A half chicken from the charcoal grill with fries and salad.",
      "Demi-poulet sur charbon de bois avec frites et salade.",
    ],
    "Le Tremblay": [
      "The breast portion of the grilled chicken, served with fries and salad.",
      "Poitrine de poulet grillé avec frites et salade.",
    ],
    "Le Victor Medina": [
      "A chicken leg from the grill, with fries and salad alongside.",
      "Cuisse de poulet grillé avec frites et salade.",
    ],
    "Combo Véronique": [
      "A mixed grill of chicken and chouriço with fries and salad.",
      "Duo de poulet et de chouriço grillés avec frites et salade.",
    ],
    "Le Mike Alves": [
      "A three-meat plate of chicken, chouriço and bifana pork with fries and salad.",
      "Trio de poulet, chouriço et porc bifana avec frites et salade.",
    ],
  },
};
export function menuCopy(v: Venue, d: Dish): Copy {
  if (d.collected) return d.collected.copy;
  const copy = notes[v.name]?.[d.name];
  if (!copy) throw new Error("Missing menu description for " + v.id + "/" + d.name);
  return copy;
}
