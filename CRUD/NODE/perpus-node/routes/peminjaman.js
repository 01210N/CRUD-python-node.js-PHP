const express = require('express');
const router = express.Router();
const pool = require('../db');

const SQL_DAFTAR = `
SELECT p.id_pinjam, a.nama, b.judul,
       DATE_FORMAT(p.tgl_pinjam, '%Y-%m-%d') AS tgl_pinjam,
       DATE_FORMAT(p.tgl_kembali, '%Y-%m-%d') AS tgl_kembali,
       p.status,
       CASE WHEN p.status = 'dipinjam'
            THEN GREATEST(DATEDIFF(CURDATE(), p.tgl_pinjam) - 7, 0)
            ELSE 0 END AS hari_terlambat
FROM peminjaman p
INNER JOIN anggota a ON a.id_anggota = p.id_anggota
INNER JOIN buku b    ON b.id_buku    = p.id_buku
`;

// READ
router.get('/', async (req, res, next) => {
  try {
    const status = req.query.status || '';
    let sql = SQL_DAFTAR;
    const params = [];

    if (status === 'dipinjam' || status === 'kembali') {
      sql += ' WHERE p.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY p.tgl_pinjam DESC, p.id_pinjam DESC';

    const [daftar] = await pool.execute(sql, params);
    res.render('peminjaman/index', { title: 'Data Peminjaman', daftar, status });
  } catch (err) {
    next(err);
  }
});

// CREATE - Form
router.get('/tambah', async (req, res, next) => {
  try {
    const [anggota] = await pool.query('SELECT id_anggota, nama FROM anggota ORDER BY id_anggota');
    const [buku] = await pool.query('SELECT id_buku, judul, stok FROM buku WHERE stok > 0 ORDER BY judul');
    const today = new Date().toISOString().split('T')[0];

    res.render('peminjaman/form', {
      title: 'Pinjam Buku',
      data: { id_anggota: '', id_buku: '', tgl_pinjam: today },
      errors: [],
      anggota,
      buku,
    });
  } catch (err) {
    next(err);
  }
});

// CREATE - Proses
router.post('/tambah', async (req, res, next) => {
  const data = {
    id_anggota: (req.body.id_anggota || '').trim(),
    id_buku: (req.body.id_buku || '').trim(),
    tgl_pinjam: (req.body.tgl_pinjam || '').trim(),
  };
  const errors = [];

  if (!data.id_anggota || !data.id_buku) {
    errors.push('Anggota dan buku wajib dipilih.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.tgl_pinjam)) {
    errors.push('Tanggal pinjam tidak valid.');
  }

  const conn = await pool.getConnection();
  try {
    if (errors.length === 0) {
      await conn.beginTransaction();

      const [rows] = await conn.execute('SELECT stok FROM buku WHERE id_buku = ? FOR UPDATE', [data.id_buku]);
      if (rows.length === 0 || rows[0].stok < 1) {
        throw new Error('Stok buku habis atau buku tidak ditemukan.');
      }

      await conn.execute(
        "INSERT INTO peminjaman (id_anggota, id_buku, tgl_pinjam, status) VALUES (?, ?, ?, 'dipinjam')",
        [data.id_anggota, data.id_buku, data.tgl_pinjam]
      );
      await conn.execute('UPDATE buku SET stok = stok - 1 WHERE id_buku = ?', [data.id_buku]);

      await conn.commit();
      conn.release();
      req.flash('success', 'Peminjaman berhasil dicatat.');
      return res.redirect('/peminjaman');
    }
  } catch (err) {
    await conn.rollback();
    errors.push(err.message);
  } finally {
    if (conn) conn.release();
  }

  try {
    const [anggota] = await pool.query('SELECT id_anggota, nama FROM anggota ORDER BY id_anggota');
    const [buku] = await pool.query('SELECT id_buku, judul, stok FROM buku WHERE stok > 0 ORDER BY judul');
    res.render('peminjaman/form', { title: 'Pinjam Buku', data, errors, anggota, buku });
  } catch (err) {
    next(err);
  }
});

// UPDATE - Pengembalian
router.post('/:id/kembalikan', async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute('SELECT id_buku, status FROM peminjaman WHERE id_pinjam = ? FOR UPDATE', [id]);
    if (rows.length === 0 || rows[0].status !== 'dipinjam') {
      throw new Error('Transaksi tidak ditemukan atau sudah dikembalikan.');
    }

    await conn.execute("UPDATE peminjaman SET status = 'kembali', tgl_kembali = CURDATE() WHERE id_pinjam = ?", [id]);
    await conn.execute('UPDATE buku SET stok = stok + 1 WHERE id_buku = ?', [rows[0].id_buku]);

    await conn.commit();
    req.flash('success', 'Buku berhasil dikembalikan.');
  } catch (err) {
    await conn.rollback();
    req.flash('danger', err.message);
  } finally {
    conn.release();
  }
  res.redirect('/peminjaman');
});

// DELETE
router.post('/:id/hapus', async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute('SELECT id_buku, status FROM peminjaman WHERE id_pinjam = ? FOR UPDATE', [id]);
    if (rows.length === 0) {
      throw new Error('Transaksi tidak ditemukan.');
    }

    if (rows[0].status === 'dipinjam') {
      await conn.execute('UPDATE buku SET stok = stok + 1 WHERE id_buku = ?', [rows[0].id_buku]);
    }
    await conn.execute('DELETE FROM peminjaman WHERE id_pinjam = ?', [id]);

    await conn.commit();
    req.flash('success', 'Transaksi berhasil dihapus.');
  } catch (err) {
    await conn.rollback();
    req.flash('danger', err.message);
  } finally {
    conn.release();
  }
  res.redirect('/peminjaman');
});

module.exports = router;
