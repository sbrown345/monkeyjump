app({
  name: "Cards",
  about:
    "Spanish words on flashcards. The ones you know come back later",
  color: "#e53e3e",
  icon: [
    "..######",
    "..#....#",
    "######.#",
    "#....#.#",
    "#....#.#",
    "#....###",
    "#....#..",
    "######..",
  ],
});

const DECK =
  "la casa:house,el perro:dog,el gato:cat,el agua:water,el pan:bread,la mesa:table,la silla:chair,el libro:book,la calle:street,el coche:car,la ciudad:city,el árbol:tree,la playa:beach,el sol:sun,la lluvia:rain,la noche:night,la mañana:morning,hoy:today,ayer:yesterday,siempre:always,nunca:never,grande:big,pequeño:small,caliente:hot,frío:cold,rápido:fast,lento:slow,feliz:happy,comer:to eat,beber:to drink,dormir:to sleep,correr:to run,leer:to read,hablar:to speak,abrir:to open,cerrar:to close,comprar:to buy,vender:to sell,ayudar:to help,buscar:to look for"
    .split(",")
    .map((c) => c.split(":"));
// For each card, how often in a row it was known, and the day it is
// due.
const my = keep({ known: [], due: [] });
let at, open;
next();

function waiting() {
  return range(DECK.length).filter((i) => (my.due[i] ?? 0) <= today());
}

function next() {
  const due = waiting();
  at = due.length ? pick(due) : -1;
  open = false;
}

function draw() {
  color(RED);
  if (at < 0) return card("Done", "All known", "Come back tomorrow");
  card(
    `${waiting().length} to do`,
    DECK[at][0],
    open ? DECK[at][1] : "Do you know it?",
  );
  buttons(open ? ["No", "Yes"] : ["Show"], (i) => {
    if (!open) {
      open = true;
      return;
    }
    my.known[at] = i ? (my.known[at] ?? 0) + 1 : 0;
    my.due[at] = i ? today() + (1 << Math.min(6, my.known[at] - 1)) : 0;
    next();
  });
}
