app({
  name: "Books",
  about: "Which page you are on, and when you will finish",
  color: "#975a16",
  icon: [
    "###..###",
    "#..##..#",
    "#..##..#",
    "#..##..#",
    "#..##..#",
    "#..##..#",
    "###..###",
    "...##...",
  ],
});

const my = keep({
  books: [{ title: "My book", page: 0, pages: 300, from: today() }],
});

function draw() {
  const at = pages(Math.max(1, my.books.length)),
    b = my.books[at];
  color(ORANGE);
  if (!b) {
    card("Books", "?", "Nothing to read?");
    return buttons(["Add"], add);
  }
  const days = Math.max(1, today() - b.from + 1),
    left = b.page ? Math.ceil((b.pages - b.page) / (b.page / days)) : 0;
  gauge(b.page / b.pages);
  card(
    b.title,
    b.page,
    b.page >= b.pages
      ? "Finished!"
      : left
        ? `of ${b.pages}, ${left} days to go`
        : `of ${b.pages} pages`,
  );
  buttons(["More", "Page"], (i) => {
    if (i)
      askNumber("On page", b.page, 0, b.pages, (n) => {
        b.page = n;
      });
    else more(at);
  });
}

function add() {
  ask("", (title) => {
    if (title)
      askNumber("Pages", 300, 10, 2000, (pages) =>
        my.books.push({ title, page: 0, pages, from: today() }),
      );
  });
}
function more(at) {
  menu("Books", ["Add a book", "Remove this one"], (i) => {
    if (i) my.books.splice(at, 1);
    else add();
  });
}
