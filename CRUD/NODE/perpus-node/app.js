const express = require('express');
const session = require('express-session');
const path = require('path');
const config = require('./config');

const bukuRouter = require('./routes/buku');
const peminjamanRouter = require('./routes/peminjaman');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
  })
);

// Flash message middleware
app.use((req, res, next) => {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  req.flash = (tipe, pesan) => {
    req.session.flash = { tipe, pesan };
  };
  next();
});

app.get('/', (req, res) => {
  res.redirect('/buku');
});

app.use('/buku', bukuRouter);
app.use('/peminjaman', peminjamanRouter);

app.listen(config.port, () => {
  console.log(`Server berjalan di http://localhost:${config.port}`);
});
