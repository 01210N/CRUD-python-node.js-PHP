const express = require('express');
const router = express.Router();
const pool = require('../db');

function ambilForm(body) {
  return {
    id_buku: (body.id_buku || '').trim().toUpperCase(),
    judul: (body.judul || '').trim(),
    pengarang: (body.pengarang || '').trim(),
    penerbit: (body.penerbit || '').trim(),
    tahun_terbit: (body.tahun_terbit || '').trim(),
    stok: (body.stok || '0').trim(),
  };
}

function validasi(b) {
  const err = [];
  if (!/^B\d{3}$/.test(b.id_buku)) {
    err.push('ID buku harus berformat Bxxx, contoh B008.');
  }
  if (!b.judul) {
    err.push('Judul wajib diisi.');
  }
  if (!b.pengarang) {
    err.push('Pengarang wajib diisi.');
  }
  if (b.tahun_terbit && !/^\d+$/.test(b.tahun_terbit)) {
    err.push('Tahun terbit harus berupa angka.');
  }
  if (!/^\d+$/.test(b.stok)) {
    err.push('Stok harus bilangan bulat >= 0.');
  }
  return err;
}

// READ
router.get('/', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    let rows;
    if (q) {
      [rows] = await pool.execute(
        'SELECT * FROM buku WHERE judul LIKE ? OR pengarang LIKE ? ORDER BY id_buku',
        [`%${q}%`, `%${q}%`]
      );
    } else {
      [rows] = await pool.query('SELECT * FROM buku ORDER BY id_buku');
    }
    res.render('buku/index', { title: 'Data Buku', daftar: rows, q });
  } catch (err) {
    next(err);
  }
});

// CREATE - Form
router.get('/tambah', (req, res) => {
  const buku = {
    id_buku: '',
    judul: '',
    pengarang: '',
    penerbit: '',
    tahun_terbit: '',
    stok: '0',
  };
  res.render('buku/form', { title: 'Tambah Buku', buku, errors: [], mode: 'tambah' });
});

// CREATE - Proses
router.post('/tambah', async (req, res, next) => {
  const buku = ambilForm(req.body);
  const errors = validasi(buku);

  if (errors.length > 0) {
    return res.render('buku/form', { title: 'Tambah Buku', buku, errors, mode: 'tambah' });
  }

  try {
    await pool.execute(
      'INSERT INTO buku (id_buku, judul, pengarang, penerbit, tahun_terbit, stok) VALUES (?, ?, ?, ?, ?, ?)',
      [
        buku.id_buku,
        buku.judul,
        buku.pengarang,
        buku.penerbit || null,
        buku.tahun_terbit ? parseInt(buku.tahun_terbit, 10) : null,
        parseInt(buku.stok, 10),
      ]
    );
    req.flash('success', 'Buku berhasil ditambahkan.');
    res.redirect('/buku');
  } catch (err) {
    if (err.errno === 1062) {
      errors.push('ID buku sudah digunakan.');
      return res.render('buku/form', { title: 'Tambah Buku', buku, errors, mode: 'tambah' });
    }
    next(err);
  }
});

// UPDATE - Form
router.get('/:id/edit', async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM buku WHERE id_buku = ?', [req.params.id]);
    if (rows.length === 0) {
      req.flash('warning', 'Buku tidak ditemukan.');
      return res.redirect('/buku');
    }
    res.render('buku/form', { title: 'Edit Buku', buku: rows[0], errors: [], mode: 'edit' });
  } catch (err) {
    next(err);
  }
});

// UPDATE - Proses
router.post('/:id/edit', async (req, res, next) => {
  const buku = ambilForm(req.body);
  buku.id_buku = req.params.id;
  const errors = validasi(buku);

  if (errors.length > 0) {
    return res.render('buku/form', { title: 'Edit Buku', buku, errors, mode: 'edit' });
  }

  try {
    await pool.execute(
      'UPDATE buku SET judul = ?, pengarang = ?, penerbit = ?, tahun_terbit = ?, stok = ? WHERE id_buku = ?',
      [
        buku.judul,
        buku.pengarang,
        buku.penerbit || null,
        buku.tahun_terbit ? parseInt(buku.tahun_terbit, 10) : null,
        parseInt(buku.stok, 10),
        buku.id_buku,
      ]
    );
    req.flash('success', 'Data buku berhasil diperbarui.');
    res.redirect('/buku');
  } catch (err) {
    next(err);
  }
});

// DELETE
router.post('/:id/hapus', async (req, res, next) => {
  try {
    const [result] = await pool.execute('DELETE FROM buku WHERE id_buku = ?', [req.params.id]);
    if (result.affectedRows > 0) {
      req.flash('success', `Buku ${req.params.id} berhasil dihapus.`);
    } else {
      req.flash('warning', 'Buku tidak ditemukan.');
    }
    res.redirect('/buku');
  } catch (err) {
    if (err.errno === 1451) {
      req.flash('danger', 'Buku tidak dapat dihapus karena memiliki riwayat peminjaman.');
      return res.redirect('/buku');
    }
    next(err);
  }
});

module.exports = router;
